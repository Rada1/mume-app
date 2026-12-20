/** @file SocialQuickTile.tsx - Compact social picker and directional shortcuts. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pencil, Repeat, X } from 'lucide-react';
import { SOCIAL_BUTTONS } from '../../constants/buttons/socials';
import { COMMAND_TREE_SOCIAL_THEMES } from '../../utils/commandTreeSocial';
import { DEFAULT_SOCIAL_BINDINGS, useSocialQuickStore, type SocialDirection } from '../../stores/useSocialQuickStore';
import { useRoomStore } from '../../stores/useRoomStore';
import { getOccupantCommandKeyword } from '../../utils/occupantKeywordUtils';
import { getRoomTargetSuggestions } from '../../objects/roomTargetSuggestions';
import { useSecondaryTouchActivation } from '../../hooks/useSecondaryTouchActivation';
import './SocialQuickTile.css';

type Direction = SocialDirection;
const GRID: Array<Direction | null> = ['nw', 'up', 'ne', 'left', null, 'right', 'sw', 'down', 'se'];
const EXTRA_GRID_SOCIALS = ['giggle', 'roar', 'snap', 'sniff', 'think', 'tip'];
const OCTANTS: Direction[] = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const HOLD_DELAY_MS = 220;
const FILTER_EDGE_SCROLL_ZONE_PX = 28;
const SOCIAL_BY_CMD = new Map(COMMAND_TREE_SOCIAL_THEMES.flatMap(theme => theme.socials.map(entry => [entry.command, entry] as const)));
const POINT_DIRECTIONS = ['north', 'east', 'south', 'west', 'up', 'down'].map(token => ({ label: token, token }));

// --- Gesture and Render Section ---
export const SocialQuickTile = ({ execute, haptic, character = '' }: { execute: (command: string) => void; haptic?: (duration: number) => void; character?: string | null }) => {
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    const [editingDirection, setEditingDirection] = useState<Direction | null>(null);
    const [activeFilter, setActiveFilter] = useState<string>('swipes');
    const [pendingCommand, setPendingCommand] = useState<string | null>(null);
    const [direction, setDirection] = useState<Direction | null>(null);
    const [cancelHovered, setCancelHovered] = useState(false);
    const characterKey = character?.trim().toLowerCase() ?? '';
    const storedBindings = useSocialQuickStore(state => state.characters[characterKey]);
    const bindings = storedBindings ? { ...DEFAULT_SOCIAL_BINDINGS, ...storedBindings } : DEFAULT_SOCIAL_BINDINGS;
    const lastCommand = useSocialQuickStore(state => state.lastActions?.[characterKey]) || bindings.left;
    const assign = useSocialQuickStore(state => state.assign);
    const recordLastAction = useSocialQuickStore(state => state.recordLastAction);
    const roomChars = useRoomStore(state => state.chars);
    const roomItems = useRoomStore(state => state.items);
    const root = useRef<HTMLDivElement>(null);
    const picker = useRef<HTMLDivElement>(null);
    const filterRow = useRef<HTMLDivElement>(null);
    const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const filterScrollFrame = useRef<number | null>(null);
    const filterEdge = useRef<{ x: number; y: number; direction: -1 | 1 } | null>(null);
    const gesture = useRef<{ pointerId: number; x: number; y: number; direction: Direction | null; revealed: boolean; cancelHovered?: boolean } | null>(null);
    const secondaryTouch = useSecondaryTouchActivation();
    const clearHold = () => { if (holdTimer.current !== null) { clearTimeout(holdTimer.current); holdTimer.current = null; } };
    const stopFilterEdgeScroll = useCallback(() => {
        filterEdge.current = null;
        if (filterScrollFrame.current !== null) {
            window.cancelAnimationFrame(filterScrollFrame.current);
            filterScrollFrame.current = null;
        }
    }, []);
    const scrollFilterAtEdge = () => {
        filterScrollFrame.current = null;
        const edge = filterEdge.current;
        const row = filterRow.current;
        if (!edge || !row || row.scrollWidth <= row.clientWidth) return;
        const rect = row.getBoundingClientRect();
        const distance = edge.direction < 0 ? edge.x - rect.left : rect.right - edge.x;
        const speed = Math.max(2, Math.ceil((FILTER_EDGE_SCROLL_ZONE_PX - distance) / 4));
        const maxScroll = row.scrollWidth - row.clientWidth;
        if ((edge.direction < 0 && row.scrollLeft <= 0) || (edge.direction > 0 && row.scrollLeft >= maxScroll)) return;
        row.scrollLeft += edge.direction * speed;
        const hoveredFilter = document.elementFromPoint?.(edge.x, edge.y)
            ?.closest<HTMLElement>('[data-social-filter]')?.dataset.socialFilter;
        if (hoveredFilter) setActiveFilter(previous => {
            if (previous !== hoveredFilter) haptic?.(10);
            return hoveredFilter;
        });
        filterScrollFrame.current = window.requestAnimationFrame(scrollFilterAtEdge);
    };
    const updateFilterEdgeScroll = (x: number, y: number) => {
        const row = filterRow.current;
        const rect = row?.getBoundingClientRect();
        if (!row || !rect || y < rect.top || y > rect.bottom || x < rect.left || x > rect.right) {
            stopFilterEdgeScroll();
            return;
        }
        const direction: -1 | 1 | null = x - rect.left < FILTER_EDGE_SCROLL_ZONE_PX
            ? -1
            : rect.right - x < FILTER_EDGE_SCROLL_ZONE_PX ? 1 : null;
        if (!direction || row.scrollWidth <= row.clientWidth
            || (direction < 0 && row.scrollLeft <= 0)
            || (direction > 0 && row.scrollLeft >= row.scrollWidth - row.clientWidth)) {
            stopFilterEdgeScroll();
            return;
        }
        filterEdge.current = { x, y, direction };
        if (filterScrollFrame.current === null) filterScrollFrame.current = window.requestAnimationFrame(scrollFilterAtEdge);
    };
    useEffect(() => () => {
        if (holdTimer.current !== null) clearTimeout(holdTimer.current);
        if (filterScrollFrame.current !== null) window.cancelAnimationFrame(filterScrollFrame.current);
    }, []);
    useEffect(() => {
        if (!open) return;
        const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node) && !picker.current?.contains(event.target as Node)) { stopFilterEdgeScroll(); setOpen(false); setEditing(false); setEditingDirection(null); setActiveFilter('swipes'); setPendingCommand(null); } };
        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, [open, stopFilterEdgeScroll]);
    const closePicker = () => { stopFilterEdgeScroll(); setOpen(false); setEditing(false); setEditingDirection(null); setActiveFilter('swipes'); setPendingCommand(null); };
    const cancelGesture = () => { clearHold(); stopFilterEdgeScroll(); gesture.current = null; setDirection(null); setCancelHovered(false); closePicker(); haptic?.(12); };
    const run = (command: string, rememberAs = command) => { clearHold(); stopFilterEdgeScroll(); gesture.current = null; setDirection(null); recordLastAction(characterKey, rememberAs); execute(command); haptic?.(12); closePicker(); };
    const roomTargets = useMemo(() => Object.values(roomChars || {})
        .filter(char => char.type !== 'you' && (char.name || '').toLowerCase() !== characterKey)
        .map(char => ({ label: char.name || char.short || getOccupantCommandKeyword(char), token: getOccupantCommandKeyword(char) }))
        .filter(entry => Boolean(entry.token)), [roomChars, characterKey]);
    const objectTargets = useMemo(() => getRoomTargetSuggestions([], roomItems, 'objects')
        .map(entry => ({ label: entry.label, token: entry.value })), [roomItems]);
    const getTargetsFor = (cmd: string) => {
        if (cmd.trim().includes(' ')) return null;
        const meta = SOCIAL_BY_CMD.get(cmd.trim().split(/\s+/)[0].toLowerCase());
        if (meta?.targetOptions?.length) return { fixed: true, items: meta.targetOptions.map(opt => ({ label: opt, token: opt })) };
        if (cmd.trim().toLowerCase() === 'point') return { fixed: false, items: [{ label: 'Self', token: 'self' }, ...POINT_DIRECTIONS, ...roomTargets, ...objectTargets] };
        if (meta?.targeted && roomTargets.length > 0) return { fixed: false, items: [{ label: 'Room', token: '' }, ...roomTargets] };
        return null;
    };
    const chooseSocial = (cmd: string) => {
        const targetInfo = getTargetsFor(cmd);
        if (targetInfo) { setPendingCommand(cmd); haptic?.(10); return; }
        run(cmd);
    };
    const activeTargetCmd = open ? (direction ? bindings[direction] : pendingCommand || lastCommand) : null;
    const activeTargets = activeTargetCmd && !editing && !editingDirection ? getTargetsFor(activeTargetCmd) : null;
    const activeTheme = COMMAND_TREE_SOCIAL_THEMES.find(theme => theme.id === activeFilter);
    const editSocials = activeTheme
        ? activeTheme.socials.map(entry => ({ id: entry.command, label: entry.command, command: entry.command }))
        : SOCIAL_BUTTONS.map(button => ({ id: button.id, label: button.label, command: button.command.split(' ')[0] }));
    return <div className="social-quick" ref={root}>
        {open && root.current && createPortal(<div ref={picker} className="social-quick-picker" role="group" aria-label="Social actions" {...secondaryTouch}
            style={document.querySelector('.app-container.is-mobile:not(.is-landscape)')
                ? { left: 0, right: 0, top: root.current.getBoundingClientRect().bottom + 4, bottom: 0, width: '100%', height: 'auto' }
                : { right: 8, bottom: window.innerHeight - root.current.getBoundingClientRect().top + 6 }}>
            <div className="social-quick-body">
                <div className="social-quick-main">
                    <div className="social-quick-header"><strong>{editingDirection ? `Choose ${editingDirection} social` : activeTheme ? activeTheme.label : 'Social'}</strong>
                        <div className="social-quick-header-actions">
                        <button type="button" aria-label={editing ? 'Done editing social swipes' : 'Edit social swipes'}
                            aria-pressed={editing} onClick={() => { haptic?.(10); setEditing(value => !value); setEditingDirection(null); setActiveFilter('swipes'); setPendingCommand(null); }}>{editing ? <Check size={16} /> : <Pencil size={16} />}</button>
                        <button type="button" data-social-cancel data-active={cancelHovered || undefined} aria-label="Cancel social" onClick={cancelGesture}><X size={18} /></button></div></div>
                    {editingDirection ? <div className="social-quick-list" role="group" aria-label={`Choose ${editingDirection} social`}>
                        {editSocials.map(item => <button key={item.id} type="button" className="social-quick-slot" onClick={() => {
                            assign(characterKey, editingDirection, item.command); setEditingDirection(null); setActiveFilter('swipes'); haptic?.(12);
                        }}>{item.label}</button>)}
                    </div> : activeTheme ? <div className="social-quick-list" role="group" aria-label={`${activeTheme.label} socials`}>
                        {activeTheme.socials.map(entry => <button key={entry.command} type="button" className="social-quick-slot"
                            data-social-cmd={entry.command}
                            data-active={pendingCommand === entry.command || undefined}
                            onClick={() => chooseSocial(entry.command)}>{entry.command}</button>)}
                    </div> : <div className="social-quick-grid" aria-label="Swipe directions">
                        {GRID.map((slot, index) => slot ? <button key={slot} type="button" className="social-quick-slot"
                            data-social-direction={slot}
                            data-active={direction === slot || pendingCommand === bindings[slot] || undefined}
                            aria-label={`${slot}: ${bindings[slot]}`} onClick={() => editing ? (haptic?.(10), setEditingDirection(slot), setActiveFilter('all')) : chooseSocial(bindings[slot])}>
                            {bindings[slot]}
                        </button> : <button key={index} type="button" className="social-quick-slot social-quick-center"
                            data-active={(!direction && gesture.current?.revealed) || pendingCommand === lastCommand || undefined}
                            aria-label={`Tap: ${lastCommand}`} onClick={() => !editing && chooseSocial(lastCommand)}>
                            <Repeat size={16} aria-hidden="true" />
                        </button>)}
                    </div>}
                    {activeFilter === 'swipes' && !editing && !editingDirection && <div className="social-quick-extra-actions" role="group" aria-label="More socials">
                        {EXTRA_GRID_SOCIALS.map(command => <button key={command} type="button"
                            data-social-cmd={command}
                            data-active={pendingCommand === command || undefined}
                            onClick={() => chooseSocial(command)}>{command}</button>)}
                    </div>}
                    <div ref={filterRow} className="social-quick-filter-row" role="group" aria-label="Social filters">
                        {editingDirection
                            ? <button type="button" aria-pressed={activeFilter === 'all'} onClick={() => setActiveFilter('all')}>All</button>
                            : <button type="button" data-social-filter="swipes" aria-pressed={activeFilter === 'swipes'} onClick={() => { haptic?.(10); setActiveFilter('swipes'); setPendingCommand(null); }}>Swipes</button>}
                        {COMMAND_TREE_SOCIAL_THEMES.map(theme => <button key={theme.id} type="button"
                            data-social-filter={theme.id}
                            aria-pressed={activeFilter === theme.id} onClick={() => { haptic?.(10); if (!editingDirection) setEditing(false); setActiveFilter(theme.id); setPendingCommand(null); }}>{theme.label}</button>)}
                    </div>
                </div>
                <div className="social-quick-targets" role={activeTargets ? 'group' : undefined} aria-label={activeTargets && activeTargetCmd ? `${activeTargetCmd} targets` : undefined} aria-hidden={!activeTargets || undefined}>
                    {activeTargets && activeTargetCmd && <>
                    <div className="social-quick-targets-heading">{activeTargetCmd}</div>
                    <div className={`social-quick-targets-list${activeTargetCmd === 'point' ? ' is-point' : ''}`}>
                        {activeTargets.items.map((item, index) => <button key={`${item.token}-${index}`} type="button"
                            className={activeTargetCmd === 'point' && POINT_DIRECTIONS.some(direction => direction.token === item.token) ? 'is-direction' : undefined}
                            onClick={() => {
                                const full = item.token ? `${activeTargetCmd} ${item.token}` : activeTargetCmd;
                                run(full, activeTargets.fixed ? full : activeTargetCmd);
                            }}>{item.label}</button>)}
                    </div>
                    </>}
                </div>
            </div>
        </div>, document.body)}
        <button type="button" className="social-quick-tile" aria-label={`Social actions: tap for ${lastCommand}, swipe 8 directions for alternatives, hold to show grid`}
            aria-expanded={open} onPointerDown={event => {
                if (event.button !== 0) return;
                event.preventDefault(); event.stopPropagation();
                clearHold();
                event.currentTarget.setPointerCapture(event.pointerId);
                gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, direction: null, revealed: false };
                holdTimer.current = setTimeout(() => {
                    if (!gesture.current) return;
                    gesture.current.revealed = true;
                    setOpen(true);
                    haptic?.(15);
                }, HOLD_DELAY_MS);
            }} onPointerMove={event => {
                const start = gesture.current;
                if (!start || start.pointerId !== event.pointerId) return;
                if (start.revealed) {
                    const hit = document.elementFromPoint?.(event.clientX, event.clientY);
                    updateFilterEdgeScroll(event.clientX, event.clientY);
                    const cancel = Boolean(hit?.closest('[data-social-cancel]'));
                    if (start.cancelHovered !== cancel) { start.cancelHovered = cancel; setCancelHovered(cancel); if (cancel) haptic?.(10); }
                    if (cancel) return;
                    const filterEl = hit?.closest<HTMLElement>('[data-social-filter]');
                    const hoveredFilter = filterEl?.dataset.socialFilter;
                    if (hoveredFilter) {
                        setActiveFilter(prev => {
                            if (prev !== hoveredFilter) haptic?.(10);
                            return hoveredFilter;
                        });
                        start.direction = null; setDirection(null); setPendingCommand(null);
                        return;
                    }
                    const cmdEl = hit?.closest<HTMLElement>('[data-social-cmd]');
                    const hoveredCmd = cmdEl?.dataset.socialCmd;
                    if (hoveredCmd) {
                        setPendingCommand(prev => {
                            if (prev !== hoveredCmd) haptic?.(10);
                            return hoveredCmd;
                        });
                        start.direction = null; setDirection(null);
                        return;
                    }
                    const hovered = hit?.closest<HTMLElement>('[data-social-direction]');
                    const hoveredDirection = (hovered?.dataset.socialDirection as Direction | undefined) ?? null;
                    if (start.direction !== hoveredDirection) {
                        if (hoveredDirection) haptic?.(10);
                        setPendingCommand(null);
                    }
                    start.direction = hoveredDirection;
                    setDirection(hoveredDirection);
                    return;
                }
                const dx = event.clientX - start.x, dy = event.clientY - start.y;
                const next = Math.hypot(dx, dy) < 18 ? null : OCTANTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
                if (start.direction !== next) { haptic?.(10); setPendingCommand(null); }
                start.direction = next; setDirection(next);
            }} onPointerUp={event => {
                const current = gesture.current;
                if (!current || current.pointerId !== event.pointerId) return;
                if (current.revealed && (current.cancelHovered || document.elementFromPoint?.(event.clientX, event.clientY)?.closest('[data-social-cancel]'))) { cancelGesture(); return; }
                clearHold();
                stopFilterEdgeScroll();
                gesture.current = null; setDirection(null);
                if (current.revealed) {
                    const hit = document.elementFromPoint?.(event.clientX, event.clientY);
                    if (current.direction) { run(bindings[current.direction]); return; }
                    const cmdEl = hit?.closest<HTMLElement>('[data-social-cmd]');
                    if (cmdEl?.dataset.socialCmd) { run(cmdEl.dataset.socialCmd); return; }
                    if (hit && !hit.closest('.social-quick-picker') && !hit.closest('.social-quick')) closePicker();
                    return;
                }
                if (current.direction) run(bindings[current.direction]);
                else run(lastCommand);
            }} onPointerCancel={event => { if (gesture.current?.pointerId === event.pointerId) cancelGesture(); }}
            onClick={event => { if (event.detail === 0) run(lastCommand); }}>
            <span>{(direction ? bindings[direction] : lastCommand).trim()}</span>
        </button>
    </div>;
};
