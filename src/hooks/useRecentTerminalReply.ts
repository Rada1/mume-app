/** @file useRecentTerminalReply.ts - Recent incoming messages available for contextual replies. */
import { useEffect, useMemo, useState } from 'react';
import { useMessageStore } from '../stores/useMessageStore';
import { getChatMessageDetails, getChatReplyDetails } from '../utils/chatWindowUtils';

// --- Recent incoming communication ---
const REPLY_LIFETIME_MS = 15_000;
export const useRecentTerminalReply = () => {
    const messages = useMessageStore(state => state.userChat);
    const [now, setNow] = useState(() => Date.now());
    const reply = useMemo(() => {
        for (let index = messages.length - 1; index >= 0; index--) {
            const message = messages[index];
            if (message.type === 'comm-continue') continue;
            const details = getChatMessageDetails(message);
            const destination = getChatReplyDetails(message);
            if (!details || details.isOutgoing || !destination || destination.command === 'narrate' || !message.timestamp) continue;
            if (Date.now() - message.timestamp >= REPLY_LIFETIME_MS) continue;
            if (['tell', 'whisper', 'ask'].includes(destination.command) && (!destination.target || destination.target === 'Someone')) continue;
            return { ...destination, timestamp: message.timestamp, id: message.id };
        }
        return null;
    }, [messages, now]);
    useEffect(() => {
        if (!reply) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.max(0, reply.timestamp + REPLY_LIFETIME_MS - Date.now()));
        return () => clearTimeout(timer);
    }, [reply]);
    return reply;
};
