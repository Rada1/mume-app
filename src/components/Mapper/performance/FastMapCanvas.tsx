/**
 * @file Performance Mode canvas bridge to the worker-owned WebGL2 map.
 */
// --- Logic Section ---

import React, { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MapCanvasProps } from '../MapCanvas';
import { perfMonitor } from '../../../utils/perfMonitor';
import { uiPerformance } from '../../../utils/uiPerformance';
import { FastMapWorkerClient } from './client';
import { centerPixelCameraOnRoom, mapWheelTarget, snapPixelCamera } from './cameraAdapter';
import { adaptMumeMap } from './mapAdapter';
import { adaptWebCockpitMap } from './adaptWebCockpitMap';
import { labelsFrom } from './canvasDataAdapters';
import { clearFastMapMetrics, setFastMapMetrics } from './fastMapTelemetry';
import { DEFAULT_MAP_BACKGROUND, readMapBackground } from './mapBackground';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { createDoorStateSnapshot, updateDoorStateSnapshot, type DoorStateSnapshot } from './doorStateAdapter';
import { buildSearchOverlay } from './searchOverlayAdapter';
import { FastMapGroupMemberSync } from './FastMapGroupMemberSync';
import { sendFastMapExploration, sendFastMapFrame } from './sendFastMapFrame';
import { applyLocalMapFlagEdits, roomFlagEditSignature } from './localMapEdits';

interface FastMapCanvasProps {
  mapProps: MapCanvasProps;
  transparentBackground: boolean;
  onFallback: (reason: string) => void;
}

type CameraState = Parameters<typeof snapPixelCamera>[0];

export const FastMapCanvas = React.memo(forwardRef<HTMLCanvasElement, FastMapCanvasProps>((props, forwardedRef) => {
  const [workerReady, setWorkerReady] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const internalRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = (forwardedRef as React.RefObject<HTMLCanvasElement>) || internalRef;
  const clientRef = useRef<FastMapWorkerClient | null>(null);
  const didInitialCenterRef = useRef(false);
  const sourceRef = useRef<{ tuples: object; canonical: object | null; revision: number; flags: string } | null>(null);
  const flagEdits = useMemo(() => roomFlagEditSignature(props.mapProps.rooms), [props.mapProps.rooms]);
  const doorStateRef = useRef<DoorStateSnapshot | null>(null);
  const labelSourceRef = useRef<{ labels: object; regionLabels: object | null } | null>(null);
  const lastRoomIdRef = useRef<string | null>(null);
  const fallbackRef = useRef(props.onFallback);
  const mapPropsRef = useRef(props.mapProps);
  const backgroundRef = useRef(DEFAULT_MAP_BACKGROUND);
  const canvasSizeRef = useRef({ width: 1, height: 1 });
  fallbackRef.current = props.onFallback;
  mapPropsRef.current = props.mapProps;

  const sendLatestFrame = useCallback(() => {
    const finish = uiPerformance.startWork("Map frame preparation");
    try { sendFastMapFrame(mapPropsRef.current, canvasRef.current, clientRef.current, backgroundRef.current, canvasSizeRef.current); }
    finally { finish(); }
  }, []);
  // Coalesce geometry reads and frame construction, not just worker messages.
  const pendingCameraFrame = useRef<number | null>(null);
  const scheduleCameraFrame = useCallback(() => {
    if (pendingCameraFrame.current !== null) return;
    pendingCameraFrame.current = requestAnimationFrame(() => {
      pendingCameraFrame.current = null;
      sendLatestFrame();
    });
  }, [sendLatestFrame]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const measure = () => {
      const width = Math.max(1, Math.round(parent.clientWidth));
      const height = Math.max(1, Math.round(parent.clientHeight));
      canvasSizeRef.current = { width, height };
      // One device pixel per CSS pixel is intentional in Performance Mode.
      const current = mapPropsRef.current;
      backgroundRef.current = readMapBackground(canvas);
      if (current.autoCenter && current.playerPosRef.current) {
        const camera = current.camera.current as CameraState;
        snapPixelCamera(camera);
        centerPixelCameraOnRoom(camera, current.playerPosRef.current, width, height, mapWheelTarget(canvas, width, height));
      }
      if (!clientRef.current) {
        canvas.width = width;
        canvas.height = height;
        try {
          clientRef.current = new FastMapWorkerClient(canvas, event => {
            if (event.type === 'ready') setWorkerReady(true);
            if (event.type === 'map-loaded') setMapLoaded(true);
            if (event.type === 'metrics') setFastMapMetrics(event.stats);
          }, reason => fallbackRef.current(reason), props.transparentBackground);
        } catch (error) {
          fallbackRef.current(error instanceof Error ? error.message : String(error));
          return;
        }
      }
      clientRef.current.resize(width, height, 1);
      sendLatestFrame();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    measure();
    return () => {
      observer.disconnect();
      clientRef.current?.dispose();
      clientRef.current = null;
      sourceRef.current = null;
      doorStateRef.current = null;
      clearFastMapMetrics();
    };
  }, [canvasRef, sendLatestFrame]);
  const retroPalette = useSettingsStore(state => state.retroColorPalette);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sync = () => {
      backgroundRef.current = readMapBackground(canvas);
      sendLatestFrame();
    };
    sync();
    const frame = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(frame);
  }, [canvasRef, props.mapProps.isDarkMode, retroPalette, sendLatestFrame]);

  useEffect(() => {
    const tryLoadMap = (): boolean => {
      const source = props.mapProps.preloadedCoordsRef.current as Readonly<Record<string, readonly unknown[]>>;
      const canonical = props.mapProps.performanceMapRef?.current ?? null;
      const labels = props.mapProps.markers;
      const regionLabels = props.mapProps.regionLabels ?? null;
      const revision = props.mapProps.performanceMapRevision ?? 0;
      const loaded = sourceRef.current;
      const labelsChanged = labelSourceRef.current?.labels !== labels || labelSourceRef.current?.regionLabels !== regionLabels;
      if (loaded?.tuples === source && loaded.canonical === canonical && loaded.revision === revision && loaded.flags === flagEdits) {
        if (doorStateRef.current) {
          const changes = updateDoorStateSnapshot(doorStateRef.current, props.mapProps.rooms, source, props.mapProps.currentRoomId);
          if (changes.length) clientRef.current?.setDoorStates(changes);
        }
        if (labelsChanged) {
          clientRef.current?.setLabels([...labelsFrom(labels, { fontSizeScale: 2.2, markerStyle: true }), ...labelsFrom(regionLabels)]);
          labelSourceRef.current = { labels, regionLabels };
        }
        scheduleCameraFrame();
        return true;
      }
      if (!canonical && Object.keys(source).length === 0) return false;
      try {
        const adapted = canonical ? adaptWebCockpitMap(canonical) : adaptMumeMap(source);
        applyLocalMapFlagEdits(adapted.map, props.mapProps.rooms);
        // Editable marker state supplies text labels; retain canonical lines/arrows.
        if (canonical && adapted.map.infomarks) adapted.map.infomarks.text.fill('');
        const doors = createDoorStateSnapshot(adapted.map, props.mapProps.rooms, source);
        adapted.map.doorOpen?.set(doors.open);
        doorStateRef.current = doors;
        setMapLoaded(false);
        clientRef.current?.loadMap(adapted);
        sendFastMapExploration(props.mapProps, clientRef.current);
        clientRef.current?.setLabels([...labelsFrom(labels, { fontSizeScale: 2.2, markerStyle: true }), ...labelsFrom(regionLabels)]);
        sourceRef.current = { tuples: source, canonical, revision, flags: flagEdits };
        labelSourceRef.current = { labels, regionLabels };
        scheduleCameraFrame();
        return true;
      } catch (error) {
        fallbackRef.current(error instanceof Error ? error.message : String(error));
        return true;
      }
    };
    if (tryLoadMap()) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts++;
      if (tryLoadMap() || attempts >= 40) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [flagEdits, props.mapProps.markers, props.mapProps.regionLabels, props.mapProps.renderVersion, props.mapProps.rooms, props.mapProps.preloadedCoordsRef, props.mapProps.performanceMapRef, props.mapProps.performanceMapRevision, props.mapProps.currentRoomId, scheduleCameraFrame]);

  useEffect(() => sendFastMapExploration(props.mapProps, clientRef.current), [props.mapProps.exploredVnums, props.mapProps.unveilMap, props.mapProps.treatMapAsExplored]);

  useEffect(() => {
    const onPerfToggle = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled: boolean }>).detail;
      clientRef.current?.setMetricsEnabled(detail?.enabled === true);
    };
    const canvas = canvasRef.current;
    let pendingFrame = 0;
    const onWheel = () => {
      if (pendingFrame) cancelAnimationFrame(pendingFrame);
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = 0;
        sendLatestFrame();
      });
    };
    canvas?.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mume-perf-hud-toggle', onPerfToggle);
    window.addEventListener('mume-mapper-camera-change', scheduleCameraFrame);
    window.addEventListener('mume-mapper-wake', sendLatestFrame);
    clientRef.current?.setMetricsEnabled(perfMonitor.enabled);
    return () => {
      canvas?.removeEventListener('wheel', onWheel);
      if (pendingFrame) cancelAnimationFrame(pendingFrame);
      window.removeEventListener('mume-perf-hud-toggle', onPerfToggle);
      window.removeEventListener('mume-mapper-camera-change', scheduleCameraFrame);
      if (pendingCameraFrame.current !== null) cancelAnimationFrame(pendingCameraFrame.current);
      pendingCameraFrame.current = null;
      window.removeEventListener('mume-mapper-wake', sendLatestFrame);
    };
  }, [canvasRef, sendLatestFrame, scheduleCameraFrame]);

  useEffect(() => {
    const roomId = props.mapProps.currentRoomId;
    const canvas = canvasRef.current;
    if (!roomId || !canvas) return;
    const changedRoom = roomId !== lastRoomIdRef.current;
    lastRoomIdRef.current = roomId;
    if (changedRoom) clientRef.current?.visitRoom(roomId);
    const rawId = roomId.replace(/^m_/, '');
    const tuple = props.mapProps.preloadedCoordsRef.current[rawId];
    const room = props.mapProps.rooms[roomId] || props.mapProps.stableRoomsRef.current[roomId];
    const position = room
      ? { x: room.x, y: room.y, z: room.z }
      : tuple ? { x: Number(tuple[0]) || 0, y: Number(tuple[1]) || 0, z: Number(tuple[2]) || 0 } : null;
    if (position) {
      props.mapProps.playerPosRef.current = position;
      const camera = props.mapProps.camera.current as CameraState;
      if ((changedRoom && (props.mapProps.autoCenter || props.mapProps.walkTargetId)) || !didInitialCenterRef.current) {
        snapPixelCamera(camera);
        const { width, height } = canvasSizeRef.current;
        centerPixelCameraOnRoom(camera, position, width, height, mapWheelTarget(canvas, width, height));
      }
      didInitialCenterRef.current = true;
    }
    scheduleCameraFrame();
  }, [canvasRef, props.mapProps.currentRoomId, props.mapProps.renderVersion, scheduleCameraFrame]);

  useEffect(() => {
    clientRef.current?.setSearchOverlay(buildSearchOverlay({
      activeMapFilter: props.mapProps.activeMapFilter,
      mapSearchQuery: props.mapProps.mapSearchQuery,
      matchedRoomIds: props.mapProps.matchedRoomIds,
      closestRoomId: props.mapProps.closestRoomId,
      selectedRoomId: props.mapProps.contextMenuRoomId,
      hoveredSearchRoomId: props.mapProps.hoveredSearchRoomId,
      hoveredRoomId: props.mapProps.hoveredRoomId,
      filterPathIds: props.mapProps.filterPathIds,
      walkPath: props.mapProps.walkPath,
      walkTargetId: props.mapProps.walkTargetId,
      rooms: props.mapProps.rooms,
      preloaded: props.mapProps.preloadedCoordsRef.current,
      canonical: props.mapProps.performanceMapRef?.current ?? null,
    }));
    scheduleCameraFrame();
  }, [
    props.mapProps.activeMapFilter,
    props.mapProps.mapSearchQuery,
    props.mapProps.matchedRoomIds,
    props.mapProps.closestRoomId,
    props.mapProps.contextMenuRoomId,
    props.mapProps.hoveredSearchRoomId,
    props.mapProps.hoveredRoomId,
    props.mapProps.filterPathIds,
    props.mapProps.walkPath,
    props.mapProps.walkTargetId,
    props.mapProps.rooms,
    props.mapProps.preloadedCoordsRef,
    props.mapProps.performanceMapRef,
    props.mapProps.performanceMapRevision,
    scheduleCameraFrame,
  ]);

  const cameraState = props.mapProps.camera.current as CameraState;
  useEffect(() => { scheduleCameraFrame(); }, [
    props.mapProps.renderVersion,
    props.mapProps.viewZ,
    props.mapProps.currentRoomId,
    props.mapProps.deathRoomId,
    props.mapProps.mapBrightness,
    props.mapProps.closestRoomId,
    props.mapProps.walkTargetId,
    props.mapProps.walkPath,
    props.mapProps.autoCenter,
    cameraState.x,
    cameraState.y,
    cameraState.zoom,
    cameraState.targetZoom,
    cameraState.zoomTransition?.endZoom,
    scheduleCameraFrame,
  ]);

  const callHandler = useCallback(<T extends React.MouseEvent | React.PointerEvent>(handler: ((event: T) => void) | undefined, onlyWhenActive = false) => (event: T) => {
    handler?.(event);
    if (!onlyWhenActive || props.mapProps.isDragging || (event.buttons ?? 0) !== 0) {
      scheduleCameraFrame();
    }
  }, [props.mapProps.isDragging, scheduleCameraFrame]);
  return (
    <>
      <FastMapGroupMemberSync mapProps={props.mapProps} clientRef={clientRef} workerReady={workerReady} />
    <canvas
      ref={canvasRef}
      className="map-canvas"
      data-map-renderer={props.transparentBackground ? 'immersion-worker' : 'performance-worker'}
      data-worker-ready={workerReady ? 'true' : 'false'}
      data-map-loaded={mapLoaded ? 'true' : 'false'}
      style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: props.mapProps.isDragging ? 'grabbing' : (props.mapProps.hoveredSearchRoomId || props.mapProps.hoveredRoomId) ? 'pointer' : 'crosshair' }}
      onMouseDown={callHandler(props.mapProps.onMouseDown)}
      onMouseMove={callHandler(props.mapProps.onMouseMove, true)}
      onMouseUp={callHandler(props.mapProps.onMouseUp)}
      onPointerDown={callHandler(props.mapProps.onPointerDown)}
      onPointerMove={callHandler(props.mapProps.onPointerMove, true)}
      onPointerUp={callHandler(props.mapProps.onPointerUp)}
    />
    </>
  );
}));

FastMapCanvas.displayName = 'FastMapCanvas';
