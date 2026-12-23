/** @file useMapperInteractions.ts — Map pointer gestures, room selection, and desktop target actions. */
// --- Logic Section ---
import { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { ExecuteCommand } from '../../types';

import { MapperRoom, MapperMarker } from './mapperTypes';
import { GRID_SIZE, DRAG_SENSITIVITY, ZOOM_SENSITIVITY, checkRoomFilter } from './mapperUtils';
import { useMapHitTest } from './hooks/useMapHitTest';
import { getButtonCommand } from '../../utils/buttonUtils';
import { fireHeldCommandAtMapOccupant } from './mapperHeldCommandTarget';
import { sanitizeGameTarget } from '../../utils/gameUtils';
import type { GmcpOccupant, GroupMember, InlineCategoryConfig } from '../../types';
import { registerOccupantTap } from './occupantAnimStore';
import { audioManager } from '../../services/audio/AudioManager';
import { dispatchMapSwipeEdgeFeedback } from '../../utils/mapSwipeFeedback';
import {
    getMapSwipeWheelGestureCell,
    getMapSwipeWheelGestureCommand,
    type MapSwipeWheelPoint,
    type MapSwipeWheelPosition
} from './mapSwipeWheelUtils';
import { applyTacticalCommandPrefix } from '../../stores/useTacticalCommandPrefixStore';
import { getMapContextMenuPosition } from '../../utils/mapContextMenuPosition';

const MAP_SWIPE_REPEAT_COMMANDS = new Set(['north', 'south', 'east', 'west', 'up', 'down']);

const getDoorScreenPosition = (
    roomId: string,
    direction: string,
    canvas: HTMLCanvasElement | null,
    camera: { x: number; y: number; zoom: number },
    rooms: Record<string, MapperRoom>,
    preloaded: Record<string, [number, number, number, number, Record<string, unknown>, string, string, string[], string[]]>
): { x: number; y: number } | null => {
    if (!canvas) return null;
    const rawId = roomId.replace(/^m_/, '');
    const room = rooms[roomId] || rooms[`m_${rawId}`] || rooms[rawId];
    const tuple = preloaded[rawId];
    const roomX = room?.x ?? tuple?.[0];
    const roomY = room?.y ?? tuple?.[1];
    if (typeof roomX !== 'number' || typeof roomY !== 'number') return null;

    const size = GRID_SIZE;
    const x = Math.round(roomX) * size;
    const y = Math.round(roomY) * size;
    const centers: Record<string, { x: number; y: number }> = {
        n: { x: x + size / 2, y }, north: { x: x + size / 2, y },
        s: { x: x + size / 2, y: y + size }, south: { x: x + size / 2, y: y + size },
        e: { x: x + size, y: y + size / 2 }, east: { x: x + size, y: y + size / 2 },
        w: { x, y: y + size / 2 }, west: { x, y: y + size / 2 },
        u: { x: x + size / 2 - 12, y: y + size / 2 - 12 }, up: { x: x + size / 2 - 12, y: y + size / 2 - 12 },
        d: { x: x + size / 2 + 12, y: y + size / 2 + 12 }, down: { x: x + size / 2 + 12, y: y + size / 2 + 12 }
    };
    const point = centers[direction.toLowerCase()];
    if (!point) return null;

    const rect = canvas.getBoundingClientRect();
    const performanceYOffset = canvas.dataset.mapRenderer === 'performance-worker' ? size : 0;
    return {
        x: rect.left + (point.x - camera.x) * camera.zoom,
        y: rect.top + (point.y - camera.y - performanceYOffset) * camera.zoom
    };
};

const getReleasedSwipeDirection = (origin: MapSwipeWheelPoint | null, point: MapSwipeWheelPoint) => {
    if (!origin) return null;
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    if (Math.hypot(dx, dy) < 25) return null;
    const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    if (angle >= 337.5 || angle < 22.5) return 'e';
    if (angle < 67.5) return 'se';
    if (angle < 112.5) return 's';
    if (angle < 157.5) return 'sw';
    if (angle < 202.5) return 'w';
    if (angle < 247.5) return 'nw';
    if (angle < 292.5) return 'n';
    return 'ne';
};

export interface InteractionDeps {
    canvasRef: React.RefObject<HTMLCanvasElement>;
    cardRef: React.RefObject<HTMLDivElement>;
    cameraRef: React.MutableRefObject<{ x: number, y: number, zoom: number }>;
    triggerRender: () => void;
    rooms: Record<string, MapperRoom>;
    markers: Record<string, MapperMarker>;
    setRooms: (fn: (prev: Record<string, MapperRoom>) => Record<string, MapperRoom>) => void;
    setMarkers: (fn: (prev: Record<string, MapperMarker>) => Record<string, MapperMarker>) => void;
    setViewZ: (z: number | null) => void;
    onRoomClick?: (roomId: string) => void;
    selectMapSearchResult?: (roomId: string) => void;
    mode: 'play' | 'edit';
    isMobile?: boolean;
    currentRoomId: string | null;
    isDesignMode: boolean;
    isMinimized: boolean;
    setIsMinimized?: (min: boolean) => void;
    setAutoCenter: (auto: boolean) => void;
    setContextMenu: (menu: any) => void;
    setInfoRoomId: (id: string | null) => void;
    setMapSwipeWheel: (position: MapSwipeWheelPosition | null) => void;
    setSelectedRoomIds: (ids: Set<string>) => void;
    selectedRoomIds: Set<string>;
    selectedMarkerId: string | null;
    setSelectedMarkerId: (id: string | null) => void;
    onEditMarker?: (id: string) => void;
    triggerHaptic: (ms: number) => void;
    joystick: any;
    btn?: any;
    heldButton?: any;
    heldButtonRef?: React.MutableRefObject<any>;
    setHeldButton?: (val: any) => void;
    target?: string;
    executeCommand: ExecuteCommand;
    startWalking: (targetId: string) => void;
    stopWalking: () => void;
    setIsDragging: (dragging: boolean) => void;
    handleAddRoom: (x: number, y: number, z: number) => void;
    viewZ: number | null;
    preloadedCoordsRef: React.MutableRefObject<Record<string, any>>;
    spatialIndexRef: React.MutableRefObject<any>;
    setIsTrackpadModifierActive?: (val: boolean) => void;
    roomExits?: string[];
    popoverState?: any;
    setPopoverState: (val: any) => void;
    setActiveSet: (setId: string) => void;
    playClickSound?: () => void;
    characterName?: string | null;
    entitiesRef: React.MutableRefObject<any>;
    inlineCategories?: InlineCategoryConfig[];
    playerColor?: string;
    npcColor?: string;
    activeMapFilter?: string | null;
    mapSearchQuery?: string;
    matchedRoomIds?: Set<string>;
    closestRoomId?: string | null;
    setHoveredSearchResult?: (roomId: string | null) => void;
    setHoveredRoom?: (roomId: string | null) => void;
    isTracingMode?: boolean;
    backgroundAlignMode?: boolean;
    calibration?: {
        bgScale: number;
        bgTranslateX: number;
        bgTranslateY: number;
        bgOpacity: number;
    };
    setCalibration?: React.Dispatch<React.SetStateAction<{
        bgScale: number;
        bgTranslateX: number;
        bgTranslateY: number;
        bgOpacity: number;
    }>>;
    onTraceClick?: (wx: number, wy: number) => void;
    onTraceHover?: (wx: number, wy: number) => void;
}

export const useMapperInteractions = (deps: InteractionDeps) => {
    const { canvasRef, cameraRef, triggerRender, rooms, markers, setRooms, setMarkers, setViewZ, onRoomClick } = deps;
    const setMapSwipeWheel = deps.setMapSwipeWheel;
    const roomCharsRef = {
        get current() { return deps.entitiesRef?.current.roomChars || {}; }
    };
    const roomPlayersRef = {
        get current() { return deps.entitiesRef?.current.roomPlayers || []; }
    };
    const roomNpcsRef = {
        get current() { return deps.entitiesRef?.current.roomNpcs || []; }
    };
    const groupMembersRef = {
        get current() { return deps.entitiesRef?.current.groupMembers || []; }
    };
    const inlineCategoriesRef = useRef(deps.inlineCategories || []);
    const characterNameRef = useRef(deps.characterName || null);
    const playerColorRef = useRef(deps.playerColor);
    const npcColorRef = useRef(deps.npcColor);

    const hitTest = useMapHitTest({
        canvasRef, cameraRef, roomsRef: { current: rooms } as any, markersRef: { current: markers } as any,
        currentRoomIdRef: { current: deps.currentRoomId } as any,
        viewZ: deps.viewZ,
        spatialIndexRef: deps.spatialIndexRef,
        preloadedCoordsRef: deps.preloadedCoordsRef,
        roomCharsRef,
        roomPlayersRef,
        roomNpcsRef,
        groupMembersRef,
        inlineCategoriesRef,
        characterNameRef,
        playerColorRef,
        npcColorRef
    });
    const hitTestRef = useRef(hitTest);
    useEffect(() => { hitTestRef.current = hitTest; }, [hitTest]);

    const [marqueeStart, setMarqueeStart] = useState<{ x: number, y: number } | null>(null);
    const [marqueeEnd, setMarqueeEnd] = useState<{ x: number, y: number } | null>(null);

    const activePointersRef = useRef<Map<number, { x: number, y: number }>>(new Map());
    const lastPointersRef = useRef<{ id: number, x: number, y: number }[]>([]);
    const lastMouseRef = useRef({ x: 0, y: 0 });
    const startMouseRef = useRef({ x: 0, y: 0 });
    const startTimeRef = useRef(0);
    const hasDraggedRef = useRef(false);
    const dragTypeRef = useRef<'pan' | 'room' | 'marker' | 'marquee' | 'joystick' | 'region-label' | 'background-align' | 'pad-pending' | null>(null);
    const padPointersRef = useRef(new Map<number, HTMLElement>());
    const padInteractionRef = useRef(false);
    const draggedMarkerRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
    const markersRefLocal = useRef(deps.markers);
    useEffect(() => { markersRefLocal.current = deps.markers; }, [deps.markers]);

    const isDraggingInternalRef = useRef(false);
    const scrollLockRef = useRef(false);
    const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
    const contextMenuTriggeredRef = useRef(false);
    const startMarkerPosRef = useRef({ x: 0, y: 0 });
    const comboFiredRef = useRef(false);
    const ignoredPointerUpsRef = useRef<Set<number>>(new Set());
    const mapLookActivatedRef = useRef(false);
    const mapSwipeOriginRef = useRef<MapSwipeWheelPoint | null>(null);
    const lastMapPointerTypeRef = useRef<string | null>(null);

    // Stable ref for event listeners to avoid re-binding
    const depsRef = useRef(deps);
    useEffect(() => { depsRef.current = deps; }, [deps]);

    const executeMapUiCommand = useCallback<ExecuteCommand>((command, ...options) => {
        depsRef.current.executeCommand(applyTacticalCommandPrefix(command), ...options);
    }, []);

    const mapSwipeRepeatTimerRef = useRef<number | null>(null);
    const mapSwipeRepeatCommandRef = useRef<string | null>(null);
    const mapSwipeRepeatFiredRef = useRef(false);

    const clearMapSwipeRepeat = useCallback(() => {
        if (mapSwipeRepeatTimerRef.current !== null) {
            window.clearInterval(mapSwipeRepeatTimerRef.current);
            mapSwipeRepeatTimerRef.current = null;
        }
        mapSwipeRepeatCommandRef.current = null;
        mapSwipeRepeatFiredRef.current = false;
    }, []);

    const updateMapSwipeRepeat = useCallback((command: string | null) => {
        const nextCommand = command && MAP_SWIPE_REPEAT_COMMANDS.has(command) ? command : null;
        if (mapSwipeRepeatCommandRef.current !== nextCommand) {
            mapSwipeRepeatCommandRef.current = nextCommand;
            mapSwipeRepeatFiredRef.current = false;
        }
        if (!nextCommand || mapSwipeRepeatTimerRef.current !== null) return;

        mapSwipeRepeatTimerRef.current = window.setInterval(() => {
            if (!mapLookActivatedRef.current) {
                clearMapSwipeRepeat();
                return;
            }
            const activeCommand = mapSwipeRepeatCommandRef.current;
            if (!activeCommand) return;
            mapSwipeRepeatFiredRef.current = true;
            executeMapUiCommand(activeCommand, false, false, false, false, { fromUi: true });
            depsRef.current.playClickSound?.();
            depsRef.current.triggerHaptic(10);
            window.dispatchEvent(new CustomEvent('mume-mapper-center-on-player'));
        }, 300);
    }, [clearMapSwipeRepeat, executeMapUiCommand]);

    useEffect(() => () => clearMapSwipeRepeat(), [clearMapSwipeRepeat]);

    const wakeCameraRender = useCallback(() => {
        window.dispatchEvent(new CustomEvent('mume-mapper-camera-change'));
    }, []);

    const clearMapLongPressHold = useCallback(() => {
        if (depsRef.current.heldButtonRef?.current?.id === 'map-long-press') {
            depsRef.current.heldButtonRef.current = null;
        }
        depsRef.current.setHeldButton?.((prev: any) => prev?.id === 'map-long-press' ? null : prev);
    }, []);

    const resetMapLookGestureState = useCallback(() => {
        clearMapLongPressHold();
        clearMapSwipeRepeat();
        depsRef.current.joystick?.stopRepeatTimer?.();
        depsRef.current.joystick?.handleJoystickCancel?.();
        depsRef.current.joystick?.setIsJoystickConsumed?.(false);
        if (depsRef.current.setIsTrackpadModifierActive) {
            depsRef.current.setIsTrackpadModifierActive(false);
        }
        contextMenuTriggeredRef.current = false;
        comboFiredRef.current = false;
        mapLookActivatedRef.current = false;
        mapSwipeOriginRef.current = null;
        setMapSwipeWheel(null);
        isDraggingInternalRef.current = false;
        dragTypeRef.current = null;
        depsRef.current.setIsDragging(false);
        setMarqueeStart(null);
        setMarqueeEnd(null);
    }, [clearMapLongPressHold, clearMapSwipeRepeat, setMapSwipeWheel]);

    const fireMapLongPressAtLogTarget = useCallback((e: PointerEvent) => {
        const element = document.elementFromPoint(e.clientX, e.clientY);
        const targetEl = element instanceof HTMLElement
            ? element.closest('.inline-btn') as HTMLElement | null
            : null;

        if (!targetEl || targetEl.getAttribute('data-targetable') === 'false') return false;

        const rawContext = targetEl.getAttribute('data-context') || targetEl.innerText.trim();
        const context = sanitizeGameTarget(rawContext) || rawContext;
        if (!context) return false;

        executeMapUiCommand(`look ${context}`, false, false, false, false, { fromUi: true });
        targetEl.classList.add('pressed');
        setTimeout(() => targetEl.classList.remove('pressed'), 350);
        resetMapLookGestureState();
        depsRef.current.playClickSound?.();
        return true;
    }, [executeMapUiCommand, resetMapLookGestureState]);

    const fireMapLongPressAtPointer = useCallback((e: PointerEvent) => {
        const activeHeld = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
        if (activeHeld?.id !== 'map-long-press') return false;
        if (activeHeld.lastTargetFireAt && Date.now() - activeHeld.lastTargetFireAt < 800) {
            resetMapLookGestureState();
            return true;
        }

        if (fireMapLongPressAtLogTarget(e)) return true;

        if (depsRef.current.isMobile && depsRef.current.mode === 'play') return false;

        const { screenToWorld, getExitAt, getOccupantAt } = hitTestRef.current;
        const world = screenToWorld(e.clientX, e.clientY);
        const exitHit = getExitAt?.(world.x, world.y);

        if (exitHit) {
            const directions: Record<string, string> = {
                n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down'
            };
            const dirName = directions[exitHit.direction] || exitHit.direction;
            const doorTarget = {
                commandTarget: `exit ${dirName}`,
                name: `exit ${dirName}`,
                kind: 'door',
                category: 'doors'
            } as any;

            if (fireHeldCommandAtMapOccupant(depsRef.current, doorTarget)) {
                resetMapLookGestureState();
                depsRef.current.triggerRender();
                return true;
            }
        }

        const occupantHit = getOccupantAt?.(world.x, world.y);
        if (!occupantHit) return false;

        if (fireHeldCommandAtMapOccupant(depsRef.current, occupantHit)) {
            registerOccupantTap(occupantHit.id, occupantHit.name, occupantHit.kind === 'player');
            resetMapLookGestureState();
            depsRef.current.triggerRender();
            return true;
        }

        return false;
    }, [fireMapLongPressAtLogTarget, resetMapLookGestureState]);

    const selectedRoomIdsRef = useRef(deps.selectedRoomIds);
    useEffect(() => { selectedRoomIdsRef.current = deps.selectedRoomIds; }, [deps.selectedRoomIds]);

    const roomsRef = useRef(rooms);
    useEffect(() => { roomsRef.current = rooms; }, [rooms]);

    const currentRoomIdRef = useRef(deps.currentRoomId);
    useEffect(() => { currentRoomIdRef.current = deps.currentRoomId; }, [deps.currentRoomId]);


    useEffect(() => { inlineCategoriesRef.current = deps.inlineCategories || []; }, [deps.inlineCategories]);
    useEffect(() => { characterNameRef.current = deps.characterName || null; }, [deps.characterName]);
    useEffect(() => { playerColorRef.current = deps.playerColor; }, [deps.playerColor]);
    useEffect(() => { npcColorRef.current = deps.npcColor; }, [deps.npcColor]);

    const onWheel = useCallback((e: WheelEvent) => {
        // IGNORE zoom if a window drag is in progress
        if (document.body.classList.contains('global-dragging')) return;

        e.preventDefault();

        if (depsRef.current.isTracingMode && e.ctrlKey && depsRef.current.setCalibration) {
            const rect = canvasRef.current!.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const cam = cameraRef.current;
            const worldX = cam.x + mx / cam.zoom;
            const worldY = cam.y + my / cam.zoom;
            const visualScaleFactor = Math.pow(1.1, e.deltaY / 100);

            depsRef.current.setCalibration(prev => {
                const oldScale = prev.bgScale || 1;
                const nextScale = Math.max(0.05, Math.min(80, oldScale * visualScaleFactor));
                const px = (worldX - prev.bgTranslateX) / oldScale;
                const py = (worldY - prev.bgTranslateY) / oldScale;
                return {
                    ...prev,
                    bgScale: nextScale,
                    bgTranslateX: worldX - px * nextScale,
                    bgTranslateY: worldY - py * nextScale
                };
            });
            triggerRender();
            return;
        }
        
        // --- Z-Axis Scrolling (Ctrl + Scroll) ---
        if (e.ctrlKey) {
            const dir = e.deltaY > 0 ? -1 : 1;
            const { setViewZ, setAutoCenter, rooms, currentRoomId, viewZ } = depsRef.current;
            
            // Get effective current Z to start from if viewZ is null
            let startZ = 0;
            if (viewZ !== null) {
                startZ = viewZ;
            } else if (currentRoomId) {
                const room = rooms[currentRoomId] || rooms[`m_${currentRoomId}`];
                startZ = room?.z || 0;
            }

            const newZ = Math.round(startZ + dir);
            setViewZ(newZ);
            setAutoCenter(false);
            triggerRender();
            return;
        }

        // --- Standard Zooming ---
        const cam = cameraRef.current as any;
        const delta = -e.deltaY;
        const scaleFactor = Math.pow(1.15, delta / 120);
        
        if (cam.targetZoom === undefined) {
            cam.targetZoom = cam.zoom;
        }
        cam.targetZoom = Math.max(0.05, Math.min(5, cam.targetZoom * scaleFactor));

        const rect = canvasRef.current!.getBoundingClientRect();
        cam.zoomAnchorX = e.clientX - rect.left;
        cam.zoomAnchorY = e.clientY - rect.top;

        depsRef.current.setAutoCenter(false);
        wakeCameraRender();
    }, [cameraRef, canvasRef, wakeCameraRender]);

    useEffect(() => {
        const cvs = canvasRef.current;
        if (!cvs) return;
        const eventRoot: HTMLElement | Document = cvs.parentElement || document;
        const currentCanvas = () => canvasRef.current || cvs;

        const getMapSwipeBounds = () => {
            const canvas = currentCanvas();
            const surface = canvas.closest('.mobile-mapper-touch-surface') || canvas.closest('.mapper-container');
            const rect = surface?.getBoundingClientRect();
            return rect
                ? { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
                : { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
        };

        const getAvailableVerticalSwipeExits = () => {
            const exits = new Set((depsRef.current.roomExits || []).map(exit => exit.toLowerCase()));
            const available = new Set<'up' | 'down'>();
            if (exits.has('up') || exits.has('u')) available.add('up');
            if (exits.has('down') || exits.has('d')) available.add('down');
            return available;
        };

        const activateMapSwipeWheel = (x: number, y: number) => {
            if (mapLookActivatedRef.current) return;
            mapLookActivatedRef.current = true;
            const origin = mapSwipeOriginRef.current || { x, y };
            setMapSwipeWheel({ x, y, originX: origin.x, originY: origin.y });
            updateMapSwipeRepeat(getMapSwipeWheelGestureCommand(origin, { x, y }, getMapSwipeBounds(), getAvailableVerticalSwipeExits()));
            depsRef.current.joystick?.stopRepeatTimer?.();
            depsRef.current.joystick?.handleJoystickCancel?.();
            depsRef.current.setInfoRoomId(null);
            depsRef.current.setPopoverState(null);
            depsRef.current.setContextMenu(null);
        };

        const markPadGesture = () => {
            if (!padPointersRef.current.size) return;
            const pads = new Set<HTMLElement>();
            padPointersRef.current.forEach(button => {
                button.dataset.mapGesture = 'true';
                const pad = button.closest<HTMLElement>('.movement-pad');
                if (pad) pads.add(pad);
            });
            pads.forEach(pad => pad.dispatchEvent(new Event('mume:movement-pad-map-gesture')));
        };

        const onDown = (e: PointerEvent, padButton?: HTMLElement) => {
            if (!padButton && e.target !== currentCanvas()) return;
            if (Array.from(padPointersRef.current.values()).some(button => button.dataset.activeMovementHold === 'true')) return;
            // IGNORE all internal map interactions if a window/cluster drag is in progress
            if (document.body.classList.contains('global-dragging')) return;
            lastMapPointerTypeRef.current = e.pointerType;

            const { cardRef, setContextMenu } = depsRef.current;
            if (cardRef.current && cardRef.current.contains(e.target as Node)) {
                scrollLockRef.current = true;
                return;
            }
            if ((e.target as HTMLElement).closest('.message-log') || (e.target as HTMLElement).closest('.hud-cluster')) {
                return;
            }
            scrollLockRef.current = false;

            // Prevent browser gestures (scrolling, etc) from stealing map input
            if (e.pointerType === 'mouse' && e.button !== 0) return; // Only allow left-click for drag
            if (!padButton) {
                if (e.cancelable) e.preventDefault();
                e.stopPropagation();
            }

            activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (padButton) {
                padInteractionRef.current = true;
                delete padButton.dataset.mapGesture;
                padPointersRef.current.set(e.pointerId, padButton);
            } else {
                try { currentCanvas().setPointerCapture(e.pointerId); } catch(err) {}
            }
            
            const pointers = Array.from(activePointersRef.current.keys()).sort((a, b) => a - b).map(id => ({ id, ...activePointersRef.current.get(id)! }));
            lastPointersRef.current = pointers;
            // console.log(`[useMapperInteractions] onDown: id=${e.pointerId}, size=${activePointersRef.current.size}, target=${(e.target as HTMLElement).className}`);

            if (activePointersRef.current.size === 1) {
                const { mode, setSelectedRoomIds } = depsRef.current;
                startMouseRef.current = { x: e.clientX, y: e.clientY };
                mapSwipeOriginRef.current = { x: e.clientX, y: e.clientY };
                lastMouseRef.current = { x: e.clientX, y: e.clientY };
                startTimeRef.current = Date.now();
                hasDraggedRef.current = false;
                dragTypeRef.current = 'room';
                contextMenuTriggeredRef.current = false;
                mapLookActivatedRef.current = false;
                if (padButton) {
                    dragTypeRef.current = 'pad-pending';
                    return;
                }
                // console.log(`[MapperInteractions] PointerDown: ${e.pointerType} x=${e.clientX} y=${e.clientY}`);

                if (depsRef.current.isTracingMode && e.ctrlKey && depsRef.current.setCalibration) {
                    dragTypeRef.current = 'background-align';
                    depsRef.current.setIsDragging(true);
                    isDraggingInternalRef.current = true;
                    depsRef.current.triggerRender();
                    return;
                }

                // Compact map drags pan the camera instead of issuing movement commands.
                const app = currentCanvas().closest('.app-container');
                const isMinimap = app?.classList.contains('is-mobile') === true
                    && (app.classList.contains('kb-open') || app.classList.contains('readability-mode') || Boolean(currentCanvas().closest('.command-tree-movement-map-slot, .mobile-log-map-slot')));

                const { screenToWorld, getRoomAt, getMarkerAt } = hitTestRef.current;
                const world = screenToWorld(e.clientX, e.clientY);

                const roomId = getRoomAt(world.x, world.y);
                const markerId = depsRef.current.isMobile && mode === 'play' ? null : getMarkerAt(world.x, world.y);
                if (markerId && mode === 'play') {
                    dragTypeRef.current = 'marker';
                    draggedMarkerRef.current = { id: markerId, offsetX: 0, offsetY: 0 };
                    return;
                }
                if (isMinimap && mode === 'play') {
                    dragTypeRef.current = 'pan';
                    return;
                }

                if (mode === 'edit') {
                    if (markerId) {
                        const marker = markersRefLocal.current[markerId];
                        if (marker) {
                            const { screenToWorld } = hitTestRef.current;
                            const world = screenToWorld(e.clientX, e.clientY);
                            const tileX = world.x / GRID_SIZE;
                            const tileY = world.y / GRID_SIZE;
                            draggedMarkerRef.current = { id: markerId, offsetX: marker.x - tileX, offsetY: marker.y - tileY };
                            dragTypeRef.current = 'marker';
                            depsRef.current.setSelectedMarkerId?.(markerId);
                        }
                    } else if (roomId) {
                        dragTypeRef.current = 'room'; // Specifically room dragging in edit mode
                        if (!selectedRoomIdsRef.current.has(roomId)) {
                            setSelectedRoomIds(new Set([roomId]));
                        }
                    } else {
                        dragTypeRef.current = 'marquee';
                        setMarqueeStart({ x: e.clientX, y: e.clientY });
                        setMarqueeEnd({ x: e.clientX, y: e.clientY });
                    }
                } else {
                    if (e.pointerType === 'touch') {
                        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                        const startX = e.clientX;
                        const startY = e.clientY;
                        longPressTimerRef.current = setTimeout(() => {
                            activateMapSwipeWheel(startX, startY);
                        }, 500);
                    }

                    // Only use joystick/trackpad mode on touch devices; mouse always pans
                    if (e.pointerType === 'touch') {
                        dragTypeRef.current = 'joystick';
                        if (depsRef.current.joystick?.handleJoystickStart) {
                            depsRef.current.joystick.handleJoystickStart(e, depsRef.current.executeCommand);
                        }
                    } else {
                        dragTypeRef.current = 'pan';
                        depsRef.current.setIsDragging(true);
                        isDraggingInternalRef.current = true;
                        depsRef.current.triggerRender();
                    }
                }
            } else if (activePointersRef.current.size === 2) {
                markPadGesture();
                if (longPressTimerRef.current) {
                    clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                }
                // If we were joysticking, cancel it so we can pan
                if (dragTypeRef.current === 'joystick') {
                    if (depsRef.current.joystick?.handleJoystickCancel) {
                        depsRef.current.joystick.handleJoystickCancel(e);
                    }
                }
                dragTypeRef.current = 'pan';
                depsRef.current.setIsDragging(true);
                isDraggingInternalRef.current = true;
                hasDraggedRef.current = true;
                depsRef.current.triggerRender();
            }
        };

        const onMove = (e: PointerEvent) => {
            if (!activePointersRef.current.has(e.pointerId)) return;
            if (padPointersRef.current.get(e.pointerId)?.dataset.activeMovementHold === 'true') return;
            
            // IGNORE all internal map interactions if a window/cluster drag is in progress
            if (document.body.classList.contains('global-dragging')) return;

            activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (mapLookActivatedRef.current) {
                const origin = mapSwipeOriginRef.current || startMouseRef.current;
                setMapSwipeWheel({ x: e.clientX, y: e.clientY, originX: origin.x, originY: origin.y });
                updateMapSwipeRepeat(getMapSwipeWheelGestureCommand(origin, { x: e.clientX, y: e.clientY }, getMapSwipeBounds(), getAvailableVerticalSwipeExits()));
            }
            
            const { setAutoCenter, setIsDragging } = depsRef.current;
            const pointers = Array.from(activePointersRef.current.keys()).sort((a, b) => a - b).map(id => ({ id, ...activePointersRef.current.get(id)! }));

            if (pointers.length === 1) {
                const p = pointers[0];
                const dx = p.x - lastMouseRef.current.x;
                const dy = p.y - lastMouseRef.current.y;
                
                if (!hasDraggedRef.current) {
                    const totalDx = p.x - startMouseRef.current.x;
                    const totalDy = p.y - startMouseRef.current.y;
                    if (Math.sqrt(totalDx * totalDx + totalDy * totalDy) > 5) {
                        hasDraggedRef.current = true;
                        if (dragTypeRef.current === 'marker' && depsRef.current.mode === 'play') {
                            dragTypeRef.current = 'pan';
                            draggedMarkerRef.current = null;
                        }
                        if (dragTypeRef.current === 'pad-pending') {
                            dragTypeRef.current = 'pan';
                            markPadGesture();
                        }
                        if (dragTypeRef.current !== 'joystick') {
                            setIsDragging(true);
                        }
                        depsRef.current.triggerRender();
                        if (longPressTimerRef.current) {
                            clearTimeout(longPressTimerRef.current);
                            longPressTimerRef.current = null;
                            if (lastMapPointerTypeRef.current === 'touch'
                                && depsRef.current.mode === 'play'
                                && dragTypeRef.current === 'joystick') {
                                activateMapSwipeWheel(p.x, p.y);
                            }
                        }
                    }
                }

                if (hasDraggedRef.current) {
                    if (dragTypeRef.current === 'marker' && draggedMarkerRef.current) {
                        if (depsRef.current.mode !== 'edit') return;
                        const { screenToWorld } = hitTestRef.current;
                        const world = screenToWorld(p.x, p.y);
                        const tileX = world.x / GRID_SIZE;
                        const tileY = world.y / GRID_SIZE;
                        const { id, offsetX, offsetY } = draggedMarkerRef.current;
                        depsRef.current.setMarkers((prev: any) => ({
                            ...prev,
                            [id]: { ...prev[id], x: tileX + offsetX, y: tileY + offsetY }
                        }));
                        triggerRender();
                    } else if (dragTypeRef.current === 'joystick') {
                        const { joystick, executeCommand, heldButton, setHeldButton, btn, target, triggerHaptic } = depsRef.current;
                        if (mapLookActivatedRef.current) {
                            // While the map wheel is open, pointer position selects a
                            // visible cell directly. Don't let joystick steering fire moves.
                            joystick?.stopRepeatTimer?.();
                        } else if (joystick?.handleJoystickMove) {
                            // If the trackpad look-modifier fired (long press), we're in "look mode".
                            // Stop any pending repeat-move timer so its haptic(10) doesn't double up
                            // with the look-activation haptic(40) as the user moves toward an inline button.
                            if (contextMenuTriggeredRef.current && joystick.stopRepeatTimer) {
                                joystick.stopRepeatTimer();
                            }
                            const dir = joystick.handleJoystickMove(e, executeCommand, !!heldButton);
                            // if (dir) console.log(`[MapperInteractions] Joystick Dir: ${dir}`);
                        }
                    } else if (dragTypeRef.current === 'background-align') {
                        const cam = cameraRef.current;
                        depsRef.current.setCalibration?.(prev => ({
                            ...prev,
                            bgTranslateX: prev.bgTranslateX - dx / cam.zoom,
                            bgTranslateY: prev.bgTranslateY - dy / cam.zoom
                        }));
                        triggerRender();
                    } else if (dragTypeRef.current === 'pan' || dragTypeRef.current === 'room') {
                        const cam = cameraRef.current;
                        cam.x -= dx / cam.zoom;
                        cam.y -= dy / cam.zoom;
                        setAutoCenter(false);
                        wakeCameraRender();
                    } else if (dragTypeRef.current === 'marquee') {
                        setMarqueeEnd({ x: p.x, y: p.y });
                        triggerRender(); // Still needed for marquee as it's not a camera change
                    }
                }
                lastMouseRef.current = { x: p.x, y: p.y };
            } else if (pointers.length === 2) {
                const p1 = pointers[0], p2 = pointers[1];
                const lastP1 = lastPointersRef.current.find(lp => lp.id === p1.id);
                const lastP2 = lastPointersRef.current.find(lp => lp.id === p2.id);

                if (lastP1 && lastP2) {
                    const lastDist = Math.sqrt(Math.pow(lastP1.x - lastP2.x, 2) + Math.pow(lastP1.y - lastP2.y, 2));
                    const currentDist = Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
                    
                    const lastMid = { x: (lastP1.x + lastP2.x) / 2, y: (lastP1.y + lastP2.y) / 2 };
                    const currentMid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

                    const cam = cameraRef.current;
                    const oldZoom = cam.zoom;

                    if (lastDist > 10) {
                        const scaleFactor = currentDist / lastDist;
                        const newZoom = Math.max(0.05, Math.min(5, cam.zoom * scaleFactor));
                        
                        const rect = canvasRef.current!.getBoundingClientRect();
                        const mx = currentMid.x - rect.left;
                        const my = currentMid.y - rect.top;
                        
                        cam.x += (mx / oldZoom) - (mx / newZoom);
                        cam.y += (my / oldZoom) - (my / newZoom);
                        cam.zoom = newZoom;
                        (cam as any).targetZoom = newZoom;
                    }

                    const dx = currentMid.x - lastMid.x;
                    const dy = currentMid.y - lastMid.y;
                    cam.x -= dx / cam.zoom;
                    cam.y -= dy / cam.zoom;

                    setAutoCenter(false);
                    // triggerRender removed - useMapAnimation handles this
                }
            }
            lastPointersRef.current = pointers;
        };

        const onUp = (e: PointerEvent) => {
            e.stopPropagation();
            const { mode, joystick, triggerHaptic, stopWalking, setInfoRoomId, setSelectedRoomIds, setIsDragging, setRooms } = depsRef.current;
            const executeMapJoystickCommand = (command: string) => executeMapUiCommand(
                command === 'flee' ? 'look' : command,
                false,
                false,
                false,
                false,
                { fromUi: true }
            );

            if (!activePointersRef.current.has(e.pointerId)) {
                if (ignoredPointerUpsRef.current.has(e.pointerId)) {
                    ignoredPointerUpsRef.current.delete(e.pointerId);
                    try { currentCanvas().releasePointerCapture(e.pointerId); } catch(err) {}
                }
                // Pointer never started on the canvas — leave it to whatever owns it
                // (popover buttons, action buttons, etc). Otherwise stale dragTypeRef
                // state from a prior canvas tap can spuriously close popovers.
                return;
            }

            if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
            
            // Capture the fired state before resetting it
            const wasLongPress = contextMenuTriggeredRef.current;
            const wasMapSwipeWheelHold = mapLookActivatedRef.current;
            if (wasMapSwipeWheelHold) {
                const origin = mapSwipeOriginRef.current || startMouseRef.current;
                const command = getMapSwipeWheelGestureCommand(
                    origin,
                    { x: e.clientX, y: e.clientY },
                    getMapSwipeBounds(),
                    getAvailableVerticalSwipeExits()
                );
                const cell = getMapSwipeWheelGestureCell(
                    origin,
                    { x: e.clientX, y: e.clientY },
                    getMapSwipeBounds(),
                    18,
                    getAvailableVerticalSwipeExits()
                );
                if (cell && cell !== 'center') dispatchMapSwipeEdgeFeedback(cell);
                const alreadyRepeated = Boolean(command
                    && MAP_SWIPE_REPEAT_COMMANDS.has(command)
                    && mapSwipeRepeatCommandRef.current === command
                    && mapSwipeRepeatFiredRef.current);
                clearMapSwipeRepeat();
                if (command && !alreadyRepeated) {
                    executeMapUiCommand(command, false, false, false, false, { fromUi: true });
                    depsRef.current.playClickSound?.();
                    triggerHaptic(10);
                }
                setMapSwipeWheel(null);
                mapSwipeOriginRef.current = null;
                // The wheel command is dispatched above; don't fall through to
                // room, occupant, or exit tap handling on the same release.
                if (joystick?.handleJoystickCancel) joystick.handleJoystickCancel(e as any);
                depsRef.current.setIsTrackpadModifierActive?.(false);
                isDraggingInternalRef.current = false;
                dragTypeRef.current = null;
                setIsDragging(false);
                setMarqueeStart(null);
                setMarqueeEnd(null);
                activePointersRef.current.clear();
                lastPointersRef.current = [];
                return;
            }

            contextMenuTriggeredRef.current = false;
            mapLookActivatedRef.current = false;
            comboFiredRef.current = false;
            scrollLockRef.current = false;
            mapSwipeOriginRef.current = null;
            activePointersRef.current.delete(e.pointerId);
            try { currentCanvas().releasePointerCapture(e.pointerId); } catch(err) {}

            if (padInteractionRef.current) {
                padPointersRef.current.delete(e.pointerId);
                const remaining = Array.from(activePointersRef.current.entries());
                lastPointersRef.current = remaining.map(([id, point]) => ({ id, ...point }));
                if (remaining.length === 1) {
                    lastMouseRef.current = { ...remaining[0][1] };
                    dragTypeRef.current = 'pan';
                } else if (remaining.length === 0) {
                    padInteractionRef.current = false;
                    isDraggingInternalRef.current = false;
                    dragTypeRef.current = null;
                    setIsDragging(false);
                }
                return;
            }

            if (fireMapLongPressAtPointer(e)) {
                for (const pointerId of activePointersRef.current.keys()) {
                    ignoredPointerUpsRef.current.add(pointerId);
                    try { currentCanvas().releasePointerCapture(pointerId); } catch(err) {}
                }
                activePointersRef.current.clear();
                lastPointersRef.current = [];
                contextMenuTriggeredRef.current = false;
                mapLookActivatedRef.current = false;
                comboFiredRef.current = false;
                if (dragTypeRef.current === 'joystick' && joystick?.handleJoystickCancel) {
                    joystick.handleJoystickCancel(e as any);
                }
                if (depsRef.current.setIsTrackpadModifierActive) {
                    depsRef.current.setIsTrackpadModifierActive(false);
                }
                isDraggingInternalRef.current = false;
                dragTypeRef.current = null;
                setIsDragging(false);
                setMarqueeStart(null);
                setMarqueeEnd(null);
                return;
            }
            
            const remPointers = Array.from(activePointersRef.current.keys()).sort((a, b) => a - b).map(id => ({ id, ...activePointersRef.current.get(id)! }));
            lastPointersRef.current = remPointers;
            if (activePointersRef.current.size === 0 && dragTypeRef.current === 'marker') {
                const markerId = draggedMarkerRef.current?.id;
                if (!hasDraggedRef.current && markerId) depsRef.current.onEditMarker?.(markerId);
                draggedMarkerRef.current = null;
                dragTypeRef.current = null;
                isDraggingInternalRef.current = false;
                setIsDragging(false);
                return;
            }

            const activeHeldForFastRelease = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
            const canFastReleaseJoystick = activePointersRef.current.size === 0
                && dragTypeRef.current === 'joystick'
                && hasDraggedRef.current
                && !wasLongPress
                && mode === 'play'
                && !activeHeldForFastRelease
                && !depsRef.current.isTracingMode;

            if (canFastReleaseJoystick) {
                const swipeDirection = joystick.currentDir;
                const result = joystick.handleJoystickEnd(
                    e as any,
                    executeMapJoystickCommand,
                    triggerHaptic
                );
                if (result === true || (typeof result === 'object' && result?.dir)) {
                    dispatchMapSwipeEdgeFeedback(getReleasedSwipeDirection(mapSwipeOriginRef.current, e) || swipeDirection || result?.dir);
                }
                stopWalking();
                if (depsRef.current.setIsTrackpadModifierActive) {
                    depsRef.current.setIsTrackpadModifierActive(false);
                }
                isDraggingInternalRef.current = false;
                dragTypeRef.current = null;
                setIsDragging(false);
                setMarqueeStart(null);
                setMarqueeEnd(null);
                return;
            }

            if (activePointersRef.current.size === 0) {
                if (mode === 'play') {
                    stopWalking();
                }

                const activeLPHeld = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
                const isMapLongPress = activeLPHeld?.id === 'map-long-press' && wasLongPress;
                let didHandleMapLongPressRelease = false;

                if (wasLongPress && mode === 'play') {
                    if (dragTypeRef.current === 'joystick' && depsRef.current.joystick?.handleJoystickCancel) {
                        depsRef.current.joystick.handleJoystickCancel(e as any);
                    }
                    if (depsRef.current.setIsTrackpadModifierActive) {
                        depsRef.current.setIsTrackpadModifierActive(false);
                    }
                    isDraggingInternalRef.current = false;
                    dragTypeRef.current = null;
                    setIsDragging(false);
                    setMarqueeStart(null);
                    setMarqueeEnd(null);
                    return;
                }

                if (dragTypeRef.current === 'joystick' || dragTypeRef.current === 'room' || dragTypeRef.current === 'pan') {
                    const isTap = !hasDraggedRef.current;

                    if (isTap && depsRef.current.popoverState && !isMapLongPress) {
                        depsRef.current.setPopoverState(null);
                        if (dragTypeRef.current === 'joystick' && depsRef.current.joystick?.handleJoystickCancel) {
                            depsRef.current.joystick.handleJoystickCancel(e as any);
                        }
                        if (depsRef.current.setIsTrackpadModifierActive) depsRef.current.setIsTrackpadModifierActive(false);
                        isDraggingInternalRef.current = false; dragTypeRef.current = null; setIsDragging(false);
                        return;
                    }

                    const { screenToWorld, getRoomAt, getExitAt, getOccupantAt } = hitTestRef.current;
                    const world = screenToWorld(e.clientX, e.clientY);

                    if (isMapLongPress) {
                        didHandleMapLongPressRelease = fireMapLongPressAtLogTarget(e);
                    }

                    // Mobile play taps select rooms even when a door or occupant covers the tile.
                    const allowMapTargetTap = !depsRef.current.isMobile || mode !== 'play';
                    const exitHit = allowMapTargetTap && !didHandleMapLongPressRelease && isTap ? getExitAt?.(world.x, world.y) : null;

                    if (exitHit) {
                        // Clean up joystick state just in case we intercepted its tap
                        if (dragTypeRef.current === 'joystick' && depsRef.current.joystick?.handleJoystickCancel) {
                            depsRef.current.joystick.handleJoystickCancel(e as any);
                        }

                        const { setPopoverState, executeCommand } = depsRef.current;
                        const directions: Record<string, string> = { 
                            n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' 
                        };
                        const dirName = directions[exitHit.direction];
                        
                        // Short Tap -> Open or Close
                        let finalDirName = dirName;
                        let finalAction = exitHit.isClosed ? 'open' : 'close';

                        // --- Dynamic Direction Correction ---
                        // If the exit we clicked belongs to room A, but we are in room B (A's neighbor),
                        // we should send the command for the reciprocal direction from B.
                        if (depsRef.current.currentRoomId && exitHit.roomId !== depsRef.current.currentRoomId) {
                            const curRoom = roomsRef.current[depsRef.current.currentRoomId] || roomsRef.current[`m_${depsRef.current.currentRoomId}`];
                            if (curRoom) {
                                // Find which exit from our current room leads to the clicked room
                                const normalizedClickedId = exitHit.roomId.replace(/^m_/, '');
                                const localExitEntry = Object.entries(curRoom.exits).find(([_, ex]) => 
                                    String(ex.target || ex.gmcpDestId || "").replace(/^m_/, '') === normalizedClickedId
                                );

                                if (localExitEntry) {
                                    const [localDir] = localExitEntry;
                                    const dirMap: Record<string, string> = { 
                                        n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down',
                                        ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest'
                                    };
                                    finalDirName = dirMap[localDir] || localDir;
                                    // console.log(`[MapperInteractions] Corrected direction: ${dirName} -> ${finalDirName} (via ${exitHit.roomId})`);
                                }
                            }
                        }

                        if (isMapLongPress) {
                            const doorTarget = {
                                commandTarget: `exit ${finalDirName}`,
                                name: `exit ${finalDirName}`,
                                kind: 'door',
                                category: 'doors'
                            } as any;

                            didHandleMapLongPressRelease = fireHeldCommandAtMapOccupant(depsRef.current, doorTarget);
                            depsRef.current.triggerRender();
                        } else if (wasLongPress && mode === 'edit') {
                            setPopoverState({
                                x: e.clientX,
                                y: e.clientY,
                                setId: 'doors',
                                direction: finalDirName,
                                accentColor: '#78350f' 
                            });
                        } else {
                            // Short Tap -> Open or Close
                            const activeHeldButton = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
                            if (activeHeldButton && !activeHeldButton.didFire && !activeHeldButton.id?.startsWith('log-inline-')) {
                                const doorTarget = {
                                    commandTarget: `exit ${finalDirName}`,
                                    name: `exit ${finalDirName}`,
                                    kind: 'door',
                                    category: 'doors'
                                } as any;

                                if (fireHeldCommandAtMapOccupant(depsRef.current, doorTarget)) {
                                    depsRef.current.triggerRender();
                                    return;
                                }
                            }

                            executeMapUiCommand(`${finalAction} exit ${finalDirName}`, false, false, false, false, { fromUi: true });
                            const feedbackPoint = getDoorScreenPosition(
                                exitHit.roomId,
                                exitHit.direction,
                                depsRef.current.canvasRef.current,
                                depsRef.current.cameraRef.current,
                                roomsRef.current,
                                depsRef.current.preloadedCoordsRef.current
                            );
                            window.dispatchEvent(new CustomEvent('map-door-tap-feedback', {
                                detail: {
                                    x: feedbackPoint?.x ?? e.clientX,
                                    y: feedbackPoint?.y ?? e.clientY,
                                    direction: exitHit.direction
                                }
                            }));
                            depsRef.current.playClickSound?.();
                        }
                        if (isTap && !isMapLongPress) depsRef.current.triggerHaptic(40);
                    } else if (!didHandleMapLongPressRelease) {
                        const occupantHit = allowMapTargetTap && isTap ? getOccupantAt?.(world.x, world.y) : null;
                        if (occupantHit) {
                            if (dragTypeRef.current === 'joystick' && depsRef.current.joystick?.handleJoystickCancel) {
                                depsRef.current.joystick.handleJoystickCancel(e as any);
                            }

                            if (fireHeldCommandAtMapOccupant(depsRef.current, occupantHit)) {
                                audioManager.playEffect('target', { skipJitter: true });
                                registerOccupantTap(occupantHit.id, occupantHit.name, occupantHit.kind === 'player');
                                depsRef.current.triggerRender();
                                if (isMapLongPress) {
                                    didHandleMapLongPressRelease = true;
                                } else {
                                    return;
                                }
                            } else {
                                audioManager.playEffect('target', { skipJitter: true });
                                registerOccupantTap(occupantHit.id, occupantHit.name, occupantHit.kind === 'player');
                                depsRef.current.triggerRender();

                                const entityId = occupantHit.id !== undefined
                                    ? `roomchars:${occupantHit.id}`
                                    : `map-${occupantHit.kind}:${occupantHit.name.toLowerCase()}`;

                                depsRef.current.setPopoverState({
                                    x: e.clientX,
                                    y: e.clientY,
                                    setId: occupantHit.category,
                                    kind: occupantHit.kind,
                                    location: 'room',
                                    category: occupantHit.category,
                                    context: occupantHit.commandTarget || occupantHit.name,
                                    entityId,
                                    menuDisplay: 'list',
                                    accentColor: occupantHit.color
                                });
                                depsRef.current.playClickSound?.();
                                depsRef.current.triggerHaptic(40);
                                return;
                            }
                        }

                        const clickedRoomId = isTap ? getRoomAt(world.x, world.y) : null;
                        if (clickedRoomId && (depsRef.current.activeMapFilter || depsRef.current.mapSearchQuery?.trim())) {
                            const rawRoomId = clickedRoomId.replace(/^m_/, '');
                            const localRoom = roomsRef.current[clickedRoomId] || roomsRef.current[`m_${rawRoomId}`] || roomsRef.current[rawRoomId];
                            const preloadedRoom = depsRef.current.preloadedCoordsRef.current?.[rawRoomId];
                            const isFilteredRoom = checkRoomFilter(
                                clickedRoomId,
                                localRoom,
                                preloadedRoom,
                                depsRef.current.activeMapFilter || '',
                                depsRef.current.mapSearchQuery || ''
                            );

                            if (isFilteredRoom) {
                                if (depsRef.current.mode === 'play' && depsRef.current.selectMapSearchResult) {
                                    depsRef.current.selectMapSearchResult(clickedRoomId);
                                    depsRef.current.playClickSound?.();
                                    depsRef.current.triggerHaptic(40);
                                    return;
                                }
                                const containerRect = depsRef.current.canvasRef.current?.parentElement?.getBoundingClientRect();
                                const isMobile = depsRef.current.isMobile;
                                const viewportBounds = {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight};
                                const bounds = isMobile ? viewportBounds : containerRect || viewportBounds;
                                const menuWidth = isMobile ? Math.min(200, window.innerWidth - 16) : 176;
                                const menuHeight = depsRef.current.mode === 'edit' ? 240 : isMobile ? 160 : 108;
                                const position = getMapContextMenuPosition({clientX: e.clientX, clientY: e.clientY, bounds, menuWidth, menuHeight});

                                depsRef.current.setContextMenu({
                                    ...position,
                                    anchor: isMobile ? {x: e.clientX, y: e.clientY, gap: GRID_SIZE * cameraRef.current.zoom + 8} : undefined,
                                    wx: Math.round(world.x / GRID_SIZE),
                                    wy: Math.round(world.y / GRID_SIZE),
                                    roomId: clickedRoomId
                                });
                                depsRef.current.playClickSound?.();
                                depsRef.current.triggerHaptic(40);
                                return;
                            }
                        }

                        if (clickedRoomId && depsRef.current.isMobile && mode === 'play') {
                            const menuWidth = Math.min(200, window.innerWidth - 16);
                            const position = getMapContextMenuPosition({
                                clientX: e.clientX,
                                clientY: e.clientY,
                                bounds: {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight},
                                menuWidth,
                                menuHeight: 160
                            });

                            depsRef.current.setContextMenu({
                                ...position,
                                anchor: {x: e.clientX, y: e.clientY, gap: GRID_SIZE * cameraRef.current.zoom + 8},
                                wx: Math.round(world.x / GRID_SIZE),
                                wy: Math.round(world.y / GRID_SIZE),
                                roomId: clickedRoomId
                            });
                            if (joystick?.handleJoystickCancel) joystick.handleJoystickCancel(e as any);
                            depsRef.current.setIsTrackpadModifierActive?.(false);
                            isDraggingInternalRef.current = false;
                            dragTypeRef.current = null;
                            setIsDragging(false);
                            setMarqueeStart(null);
                            setMarqueeEnd(null);
                            depsRef.current.playClickSound?.();
                            depsRef.current.triggerHaptic(40);
                            return;
                        }
                    }

                    if (!exitHit && !didHandleMapLongPressRelease && !isMapLongPress && dragTypeRef.current === 'joystick') {
                        // Priority 2: Standard Joystick Tap/Release
                        const activeHeldButton = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
                        const swipeDirection = joystick.currentDir;
                        const resultData = joystick.handleJoystickEnd(e as any, executeMapJoystickCommand, triggerHaptic, !!activeHeldButton);
                        if (resultData === true || (typeof resultData === 'object' && resultData?.dir)) {
                            dispatchMapSwipeEdgeFeedback(getReleasedSwipeDirection(mapSwipeOriginRef.current, e) || swipeDirection || resultData?.dir);
                        }
                        
                        const isJoyTap = resultData === true || (typeof resultData === 'object' && resultData.isCenterTap);
                        const comboDir = (typeof resultData === 'object') ? resultData.dir : null;

                        // --- TRACKPAD COMBO LOGIC (Requirements 4 & 5) ---
                        if (activeHeldButton?.dx !== undefined && !comboFiredRef.current) {
                            const button = depsRef.current.btn?.buttons?.find((b: any) => b.id === activeHeldButton.id);
                            if (button) {
                                const result = getButtonCommand(
                                    button,
                                    activeHeldButton.dx,
                                    activeHeldButton.dy,
                                    undefined,
                                    undefined,
                                    activeHeldButton.modifiers,
                                    { currentDir: comboDir, isTargetModifierActive: false },
                                    depsRef.current.target,
                                    isJoyTap,
                                    activeHeldButton.commandPrefixes || []
                                );
                                
                                if (result) {
                                    if (isJoyTap) {
                                        if (result.actionType === 'nav') {
                                            depsRef.current.setActiveSet(result.cmd);
                                        } else if (['assign', 'menu', 'select-assign', 'select-recipient'].includes(result.actionType || '')) {
                                            const isDial = button.menuDisplay === 'dial';
                                            const fingerX = (activeHeldButton.initialX || 0) + (activeHeldButton.dx || 0);
                                            const fingerY = (activeHeldButton.initialY || 0) + (activeHeldButton.dy || 0);

                                            let finalContext = result.modifiers || button.label;
                                            if (result.actionType === 'select-assign' && !result.modifiers && result.dir) {
                                                const swipeToDir: Record<string, string> = { up: 'north', down: 'south', left: 'west', right: 'east', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest' };
                                                finalContext = swipeToDir[result.dir] || result.dir;
                                            }

                                            depsRef.current.setPopoverState({
                                                x: isDial ? window.innerWidth / 2 : fingerX,
                                                y: isDial ? window.innerHeight / 2 : fingerY,
                                                setId: result.cmd,
                                                context: finalContext,
                                                assignSourceId: (result.actionType === 'assign' || result.actionType === 'select-assign') ? button.id : undefined,
                                                assignSwipeDir: result.dir,
                                                executeAndAssign: result.actionType === 'select-assign',
                                                menuDisplay: button.menuDisplay,
                                                accentColor: button.style.borderColor || button.style.backgroundColor,
                                                type: result.actionType === 'select-recipient' ? 'give-recipient-select' : undefined
                                            });
                                        } else {
                                            executeMapUiCommand(result.cmd, false, false, false, false, { fromUi: true });
                                            depsRef.current.playClickSound?.();
                                        }
                                    } else if (comboDir) {
                                        executeMapUiCommand(result.cmd, false, false, false, false, { fromUi: true });
                                        depsRef.current.playClickSound?.();
                                    }
                                    depsRef.current.setHeldButton?.((prev: any) => prev ? { ...prev, lastTargetFireAt: Date.now() } : null);
                                    comboFiredRef.current = true;
                                    depsRef.current.triggerHaptic(60);
                                }
                            }
                        }
                    } else if (depsRef.current.isTracingMode && isTap) {
                        depsRef.current.onTraceClick?.(world.x, world.y);
                    } else if (!exitHit && isTap && !wasLongPress && mode === 'edit') {
                        // Priority 3: Standard Room Info
                        const clickedRoomId = getRoomAt(world.x, world.y);
                        if (clickedRoomId) {
                            setInfoRoomId(clickedRoomId);
                            depsRef.current.playClickSound?.();
                        }
                    }
                } else if (dragTypeRef.current === 'marquee' && marqueeStart && marqueeEnd) {
                    const { screenToWorld } = hitTestRef.current;
                    const w1 = screenToWorld(marqueeStart.x, marqueeStart.y), w2 = screenToWorld(marqueeEnd.x, marqueeEnd.y);
                    const x1 = Math.min(w1.x, w2.x), y1 = Math.min(w1.y, w2.y), x2 = Math.max(w1.x, w2.x), y2 = Math.max(w1.y, w2.y);
                    const currentZ = currentRoomIdRef.current ? (roomsRef.current[currentRoomIdRef.current]?.z || 0) : 0;
                    const newSelection = new Set(e.shiftKey ? selectedRoomIdsRef.current : []);
                    Object.values(roomsRef.current).forEach(r => {
                        const rx = r.x * GRID_SIZE, ry = r.y * GRID_SIZE;
                        if (rx >= x1 - GRID_SIZE && rx <= x2 && ry >= y1 - GRID_SIZE && ry <= y2 && (r.z || 0) === currentZ) newSelection.add(r.id);
                    });
                    setSelectedRoomIds(newSelection);
                }
                if (dragTypeRef.current === 'room' && selectedRoomIdsRef.current.size > 0 && hasDraggedRef.current) {
                    setRooms(prev => {
                        const next = { ...prev };
                        selectedRoomIdsRef.current.forEach(id => { if (next[id]) next[id] = { ...next[id], x: Math.round(next[id].x), y: Math.round(next[id].y) }; });
                        return next;
                    });
                }
                if (depsRef.current.setIsTrackpadModifierActive) {
                    depsRef.current.setIsTrackpadModifierActive(false);
                }
                if (isMapLongPress) {
                    const latestHeld = depsRef.current.heldButtonRef?.current || depsRef.current.heldButton;
                    if (!didHandleMapLongPressRelease && !latestHeld?.didFire) {
                        const cmd = depsRef.current.target ? `look ${depsRef.current.target}` : 'look';
                        executeMapUiCommand(cmd, false, false, false, false, { fromUi: true });
                        depsRef.current.playClickSound?.();
                    }
                    resetMapLookGestureState();
                }
                isDraggingInternalRef.current = false; dragTypeRef.current = null; setIsDragging(false);
                setMarqueeStart(null); setMarqueeEnd(null);
            } else if (activePointersRef.current.size === 1) {
                const pointer = remPointers[0];
                lastMouseRef.current = { x: pointer.x, y: pointer.y };
                dragTypeRef.current = 'pan';
            }
        };

        const onCancel = (e: PointerEvent) => {
            const { setIsDragging, joystick } = depsRef.current;
            activePointersRef.current.delete(e.pointerId);
            try { currentCanvas().releasePointerCapture(e.pointerId); } catch(err) {}
            padPointersRef.current.delete(e.pointerId);
            if (activePointersRef.current.size === 0) padInteractionRef.current = false;

            if (dragTypeRef.current === 'joystick' && joystick?.handleJoystickCancel) {
                joystick.handleJoystickCancel(e);
            }

            if (activePointersRef.current.size === 0) {
                if (depsRef.current.setIsTrackpadModifierActive) {
                    depsRef.current.setIsTrackpadModifierActive(false);
                }
                // Cancel map long-press targeting mode without firing any command
                clearMapLongPressHold();
                clearMapSwipeRepeat();
                contextMenuTriggeredRef.current = false;
                mapLookActivatedRef.current = false;
                mapSwipeOriginRef.current = null;
                setMapSwipeWheel(null);
                isDraggingInternalRef.current = false;
                dragTypeRef.current = null;
                setIsDragging(false);
                setMarqueeStart(null);
                setMarqueeEnd(null);
            }
        };

        const onHover = (e: PointerEvent) => {
            if (depsRef.current.isTracingMode) {
                const { screenToWorld } = hitTestRef.current;
                const world = screenToWorld(e.clientX, e.clientY);
                depsRef.current.onTraceHover?.(world.x, world.y);
                depsRef.current.setHoveredSearchResult?.(null);
                depsRef.current.setHoveredRoom?.(null);
                return;
            }

            const { screenToWorld, getRoomAt } = hitTestRef.current;
            const world = screenToWorld(e.clientX, e.clientY);
            const roomId = e.pointerType === 'mouse' && !isDraggingInternalRef.current
                ? getRoomAt(world.x, world.y, true)
                : null;
            depsRef.current.setHoveredRoom?.(roomId ?? null);

            const { matchedRoomIds, closestRoomId, setHoveredSearchResult } = depsRef.current;
            if (isDraggingInternalRef.current || (!depsRef.current.activeMapFilter && !depsRef.current.mapSearchQuery?.trim()) || !matchedRoomIds?.size || !setHoveredSearchResult) {
                setHoveredSearchResult?.(null);
                return;
            }
            if (!roomId) {
                setHoveredSearchResult(null);
                return;
            }
            const normalizeId = (id: string) => id.replace(/^(m_|r_)/, '');
            const rawId = normalizeId(roomId);
            const isMatched = matchedRoomIds.has(roomId)
                || matchedRoomIds.has(rawId)
                || matchedRoomIds.has(`m_${rawId}`)
                || matchedRoomIds.has(`r_${rawId}`);
            if (!isMatched || (closestRoomId && normalizeId(closestRoomId) === rawId)) {
                setHoveredSearchResult(null);
                return;
            }

            const localRoom = roomsRef.current[roomId] || roomsRef.current[`m_${rawId}`] || roomsRef.current[rawId];
            const preloadedRoom = depsRef.current.preloadedCoordsRef.current?.[rawId];
            const roomX = localRoom?.x ?? preloadedRoom?.[0];
            const roomY = localRoom?.y ?? preloadedRoom?.[1];
            if (roomX === undefined || roomY === undefined) {
                setHoveredSearchResult(null);
                return;
            }
            const centerX = Math.round(roomX) * GRID_SIZE + GRID_SIZE / 2;
            const centerY = Math.round(roomY) * GRID_SIZE + GRID_SIZE / 2;
            const pointerDistancePx = Math.hypot(world.x - centerX, world.y - centerY) * cameraRef.current.zoom;
            setHoveredSearchResult(pointerDistancePx <= 15 ? roomId : null);
        };

        const onPointerLeave = () => {
            depsRef.current.setHoveredSearchResult?.(null);
            depsRef.current.setHoveredRoom?.(null);
        };

        const onContextMenu = (e: MouseEvent) => {
            e.preventDefault();
            if (mapLookActivatedRef.current || lastMapPointerTypeRef.current === 'touch') return;
            const { screenToWorld, getRoomAt, getMarkerAt } = hitTestRef.current;
            const world = screenToWorld(e.clientX, e.clientY);
            const clickedRoomId = getRoomAt(world.x, world.y);
            const clickedMarkerId = depsRef.current.isMobile && depsRef.current.mode === 'play' ? null : getMarkerAt(world.x, world.y);
            if (clickedMarkerId) { depsRef.current.onEditMarker?.(clickedMarkerId); return; }
            if (!clickedRoomId && depsRef.current.mode !== 'edit') return;

            // Right-click should offer a choice (Walk Here / Room Info / ...) via
            // the context menu rather than jumping straight into the info card.
            // Empty-space menus also expose the saved marker manager in play mode.

            const containerRect = depsRef.current.canvasRef.current?.parentElement?.getBoundingClientRect();
            const isMobile = depsRef.current.isMobile;
            const viewportBounds = {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight};
            const bounds = isMobile ? viewportBounds : containerRect || viewportBounds;
            const menuWidth = isMobile ? Math.min(200, window.innerWidth - 16) : 176;
            const menuHeight = depsRef.current.mode === 'edit' ? 240 : isMobile ? 160 : 108;
            const position = getMapContextMenuPosition({clientX: e.clientX, clientY: e.clientY, bounds, menuWidth, menuHeight});

            depsRef.current.setContextMenu({
                ...position,
                anchor: isMobile ? {x: e.clientX, y: e.clientY, gap: GRID_SIZE * cameraRef.current.zoom + 8} : undefined,
                wx: Math.round(world.x / GRID_SIZE),
                wy: Math.round(world.y / GRID_SIZE),
                roomId: clickedRoomId,
                markerId: clickedMarkerId
            });
            depsRef.current.playClickSound?.();
        };

        const onCanvasDown = (event: Event) => onDown(event as PointerEvent);
        const onPadDown = (event: PointerEvent) => {
            if (!depsRef.current.isMobile || event.pointerType !== 'touch') return;
            const target = event.target instanceof Element ? event.target : null;
            const button = target?.closest<HTMLElement>('.is-movement-branch .movement-pad-cell');
            const branch = button?.closest('.is-movement-branch');
            const slot = currentCanvas().closest('.command-tree-movement-map-slot[data-map-visible="true"]');
            if (!button || !branch || !slot || slot.parentElement !== branch.parentElement) return;
            onDown(event, button);
        };
        const onCanvasWheel = (event: Event) => {
            if (event.target === currentCanvas()) onWheel(event as WheelEvent);
        };
        const onCanvasHover = (event: Event) => {
            if (event.target === currentCanvas()) onHover(event as PointerEvent);
        };
        const onCanvasOut = (event: Event) => {
            const pointerEvent = event as PointerEvent;
            const canvas = currentCanvas();
            if (pointerEvent.target === canvas && !(pointerEvent.relatedTarget instanceof Node && canvas.contains(pointerEvent.relatedTarget))) onPointerLeave();
        };
        const onCanvasContextMenu = (event: Event) => {
            if (event.target === currentCanvas()) onContextMenu(event as MouseEvent);
        };

        eventRoot.addEventListener('pointerdown', onCanvasDown, { passive: false });
        window.addEventListener('pointerdown', onPadDown, true);
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onUp, { passive: false });
        window.addEventListener('pointercancel', onCancel, { passive: false });
        eventRoot.addEventListener('wheel', onCanvasWheel, { passive: false });
        eventRoot.addEventListener('pointermove', onCanvasHover, { passive: true });
        eventRoot.addEventListener('pointerout', onCanvasOut);
        eventRoot.addEventListener('contextmenu', onCanvasContextMenu);

        return () => {
            eventRoot.removeEventListener('pointerdown', onCanvasDown);
            window.removeEventListener('pointerdown', onPadDown, true);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
            eventRoot.removeEventListener('wheel', onCanvasWheel);
            eventRoot.removeEventListener('pointermove', onCanvasHover);
            eventRoot.removeEventListener('pointerout', onCanvasOut);
            eventRoot.removeEventListener('contextmenu', onCanvasContextMenu);
            // DO NOT clear activePointersRef or isDraggingInternal here if it's just a re-render
        };
    }, [canvasRef, clearMapSwipeRepeat, executeMapUiCommand, updateMapSwipeRepeat]); // Stable effect

    const outputMarquee = useMemo(() => ({ start: marqueeStart, end: marqueeEnd }), [marqueeStart, marqueeEnd]);

    return { marquee: outputMarquee };
};
