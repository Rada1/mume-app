/** @file useExpandedRoomContents.ts — Live exits and described occupants for the map room panel. */
import { useMemo } from 'react';
import { useGame, useVitals } from '../context/GameContext';
import { useActiveRoom } from '../stores/useActiveGameState';
import { useMessageStore } from '../stores/useMessageStore';
import { useUIStore } from '../stores/useUIStore';
import { getCommandRoomActionTargets, type CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { useMovementPadExits } from './useMovementPadExits';
import { useMumeTwoObjectRows } from './useMumeTwoObjectRows';
import { sceneActorContinuation } from './useMumeTwoScene';
import { stripAnsiCodes } from '../utils/ansi';
import { expandedRoomLines } from '../utils/expandedRoomLines';

const directions: Record<string, string> = {
    n: 'North', ne: 'Northeast', e: 'East', se: 'Southeast', s: 'South',
    sw: 'Southwest', w: 'West', nw: 'Northwest', u: 'Up', d: 'Down',
};

// --- Room contents and interactions ---
export function useExpandedRoomContents() {
    const game = useGame();
    const { setTarget } = useVitals();
    const room = useActiveRoom();
    const messages = useMessageStore(state => state.user);
    const toggleSelection = useUIStore(state => state.toggleObjectSelection);
    const setPopoverState = useUIStore(state => state.setPopoverState);
    const { normalizedExitSet, getDoorState } = useMovementPadExits(room.exits, room.rawExits);
    const targets = useMemo(() => getCommandRoomActionTargets(game.roomPlayers, game.roomNpcs, game.roomItems),
        [game.roomPlayers, game.roomNpcs, game.roomItems]);
    const characters = targets.filter(entry => entry.group !== 'objects');
    const objects = targets.filter(entry => entry.group === 'objects');
    const roomKey = room.roomNum > 0 ? `#${room.roomNum}` : `room:${room.roomName}`;
    const objectRows = useMumeTwoObjectRows(roomKey, objects, messages);
    const observedLines = useMemo(() => expandedRoomLines(messages, room.roomName), [messages, room.roomName]);
    const occupants = new Map([...game.roomPlayers, ...game.roomNpcs].map(person => [`roomchars:${person.id}`, person]));
    const rows = [...characters.map(entry => ({ entry, label: entry.label,
        description: sceneActorContinuation(stripAnsiCodes(occupants.get(entry.id)?._visibleRoomPresence?.line || ''), entry.label) || '' })),
    ...objects.map(entry => ({ entry, label: objectRows.get(entry.id)?.label || entry.label,
        description: objectRows.get(entry.id)?.text || '' }))];
    const exits = Object.entries(directions).filter(([key]) => normalizedExitSet.has(key))
        .map(([key, label]) => ({ key, label, door: getDoorState(key) }));
    const select = (entry: CommandActionTargetEntry, anchor: HTMLElement) => {
        const selected = useUIStore.getState().selectedTarget;
        if (selected?.id === entry.id) {
            const rect = anchor.getBoundingClientRect();
            setPopoverState({ x: rect.left + rect.width / 2, y: rect.bottom, sourceHeight: rect.height,
                sourceRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                type: 'menu', setId: entry.category, category: entry.category, context: entry.context,
                entityId: entry.id, menuDisplay: 'list', preferSide: 'top' });
            return;
        }
        toggleSelection({ id: entry.id, setId: entry.category, category: entry.category, context: entry.context });
        setTarget(entry.context);
        setPopoverState(null);
    };
    const move = (key: string, closed: boolean, locked: boolean) => game.executeCommand(
        closed ? `${locked ? 'unlock' : 'open'} exit ${key}` : key,
        false, false, false, false, { fromUi: true, shouldFocus: false });
    return { exits, rows, observedLines, select, move, onLogClick: game.handleLogClick,
        onLogPointerDown: game.handleLogPointerDown, onLogPointerUp: game.handleLogPointerUp };
}
