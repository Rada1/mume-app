/** @file useRecentRoomDeathPrediction.ts — Detect a recent creature death in the current room for Loot suggestions. */
import { useMemo } from 'react';
import type { Message } from '../types';
import { useMessageStore } from '../stores/useMessageStore';

// --- Current room death check ---
const MAX_LOOKBACK = 150;
const MOVE_LINE_PATTERN = /\byou (?:move|ride|walk|run)\s+(?:north|south|east|west|up|down)\b/i;
const DEATH_LINE_PATTERN = /\bis dead!\s*r\.i\.p\.?/i;
const SELF_DEATH_PATTERN = /^\s*you are dead!\s*r\.i\.p\.?/i;

export const hasRecentDeathInCurrentRoom = (messages: Message[]): boolean => {
    const start = Math.max(0, messages.length - MAX_LOOKBACK);
    for (let index = messages.length - 1; index >= start; index--) {
        const message = messages[index];
        if (message.isSnoop || message.isComm) continue;
        const text = message.textOnly || message.textRaw || '';
        if (message.isRoomArrival || MOVE_LINE_PATTERN.test(text)) return false;
        if (message.type !== 'user' && (message.isRipMessage || DEATH_LINE_PATTERN.test(text)) && !SELF_DEATH_PATTERN.test(text)) {
            return true;
        }
    }
    return false;
};

export const useRecentRoomDeathPrediction = (): boolean => {
    const messages = useMessageStore(state => state.user);
    return useMemo(() => hasRecentDeathInCurrentRoom(messages), [messages]);
};
