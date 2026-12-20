/**
 * @file roomBlockBatch.ts
 * @description Annotates room block messages across one or more log flush batches so split-frame rooms keep consistent block, contents, and collapse metadata.
 */

import type { Message } from '../types';
import type { MovementDirection } from './movementDirections';
import { isEnvironmentEventLine } from './environmentEventUtils';
import { hasXmlTag } from './xmlTagUtils';

// --- Logic Section: Types & Normalization ---

export type RoomBlockSection = 'objects' | 'mobs' | 'players' | 'exits';

export interface ActiveRoomBlockState {
    terrain?: string;
    roomArrivalDirection?: MovementDirection;
    isRoomArrival: boolean;
    suppressArrivalRoomText?: boolean;
    roomDescNorm: string;
    markedContentsStart: boolean;
    prevSection: RoomBlockSection | null;
    isSnoop: boolean;
}

export interface RoomBlockBatchResult {
    nextActiveRoomBlock: ActiveRoomBlockState | null;
    closedByTerminator: boolean;
}

const normalizeRoomLineText = (value?: string | null): string =>
    (value || '').replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

const isRoomBlockTerminator = (m: Message, expectedIsSnoop: boolean): boolean => (
    m.type === 'prompt' || m.type === 'user' || m.type === 'snoop-command' ||
    m.type === 'weather' || m.type === 'gmcp-event' || m.type === 'movement' ||
    m.type === 'status-event' || hasXmlTag(m.textRaw, 'status') ||
    isEnvironmentEventLine(m.textOnly || m.textRaw) || Boolean(m.isComm) ||
    Boolean(m.isSocial) || Boolean(m.isCombat) || Boolean(m.isSnoop) !== expectedIsSnoop
);

// --- Logic Section: Batch Annotation ---

export function annotateRoomBlockBatch(
    pending: Message[],
    activeRoomBlock: ActiveRoomBlockState | null,
    fallbackRoomDesc: string | null | undefined,
    classifyRoomSection: (message: Message) => RoomBlockSection | null
): RoomBlockBatchResult {
    const roomNameIdx = pending.findIndex(m => m.isRoomName);
    let state: ActiveRoomBlockState | null = null;
    let startIdx = 0;

    if (roomNameIdx !== -1) {
        const roomNameMsg = pending[roomNameIdx];
        const isRoomArrival = Boolean(roomNameMsg.roomArrivalDirection || roomNameMsg.isRoomArrival);
        state = {
            terrain: roomNameMsg.terrain,
            roomArrivalDirection: roomNameMsg.roomArrivalDirection,
            isRoomArrival,
            suppressArrivalRoomText: roomNameMsg.suppressArrivalRoomText,
            roomDescNorm: normalizeRoomLineText(fallbackRoomDesc),
            markedContentsStart: false,
            prevSection: null,
            isSnoop: Boolean(roomNameMsg.isSnoop),
        };
        pending[roomNameIdx] = {
            ...roomNameMsg,
            isRoomArrival,
        };
        startIdx = roomNameIdx + 1;
    } else if (activeRoomBlock) {
        state = {
            ...activeRoomBlock,
            roomDescNorm: activeRoomBlock.roomDescNorm || normalizeRoomLineText(fallbackRoomDesc),
        };
        startIdx = 0;
    } else {
        return { nextActiveRoomBlock: null, closedByTerminator: false };
    }

    let closedByTerminator = false;
    for (let i = startIdx; i < pending.length; i++) {
        const m = pending[i];
        if (isRoomBlockTerminator(m, state.isSnoop)) {
            closedByTerminator = true;
            break;
        }
        const lineNorm = normalizeRoomLineText(m.textOnly || m.textRaw);
        const isDescLine = m.type === 'room-description'
            || (!state.markedContentsStart && Boolean(state.roomDescNorm) && lineNorm.length >= 2 && state.roomDescNorm.includes(lineNorm));
        const isContents = !m.isEmpty && !isDescLine;

        let roomSection: RoomBlockSection | undefined;
        let isRoomSectionStart = false;
        if (isContents) {
            const section = classifyRoomSection(m) || state.prevSection || 'objects';
            isRoomSectionStart = section !== state.prevSection;
            state.prevSection = section;
            roomSection = section;
        }

        const isRoomContentsLine = isContents || state.markedContentsStart;
        pending[i] = {
            ...m,
            isRoomBlock: true,
            terrain: m.terrain ?? state.terrain,
            roomArrivalDirection: state.roomArrivalDirection,
            isRoomArrival: state.isRoomArrival,
            suppressArrivalRoomText: state.suppressArrivalRoomText,
            isRoomContentsStart: !state.markedContentsStart && isContents,
            isRoomContentsLine,
            roomSection,
            isRoomSectionStart,
        };
        if (isContents) state.markedContentsStart = true;
    }

    return {
        nextActiveRoomBlock: closedByTerminator ? null : state,
        closedByTerminator,
    };
}
