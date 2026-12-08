/** @file useRecentFollowInvitation.ts - Tracks a recent room beckon to follow its speaker. */
import { useEffect, useMemo, useState } from 'react';
import { useMessageStore } from '../stores/useMessageStore';

// --- Recent invitation ---
const INVITATION_LIFETIME_MS = 15_000;
const FOLLOW_INVITATION = /^(.+?)\s+beckons for (?:everyone|you) to follow (?:him|her|them|you)\.?$/i;

export const useRecentFollowInvitation = (): string | null => {
    const messages = useMessageStore(state => state.user);
    const [now, setNow] = useState(() => Date.now());
    const invitation = useMemo(() => {
        for (let index = messages.length - 1; index >= Math.max(0, messages.length - 100); index--) {
            const message = messages[index];
            if (!message.timestamp || Date.now() - message.timestamp >= INVITATION_LIFETIME_MS) break;
            if (message.isSnoop || message.isComm) continue;
            const text = (message.textOnly || message.textRaw || '').replace(/<[^>]*>/g, '').trim();
            if (message.type === 'user' && /^(?:follow|flee|north|south|east|west|up|down)\b/i.test(text)) return null;
            if (message.isRoomArrival || message.isRoomName || /^you (?:now )?follow\b/i.test(text)) return null;
            const match = message.type !== 'user' ? FOLLOW_INVITATION.exec(text) : null;
            if (match) return { name: match[1].trim(), expiresAt: message.timestamp + INVITATION_LIFETIME_MS };
        }
        return null;
    }, [messages, now]);
    useEffect(() => {
        if (!invitation) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.max(0, invitation.expiresAt - Date.now()));
        return () => clearTimeout(timer);
    }, [invitation]);
    return invitation && invitation.expiresAt > Date.now() ? invitation.name : null;
};
