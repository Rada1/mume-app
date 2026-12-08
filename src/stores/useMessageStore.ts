/**
 * @file useMessageStore.ts
 * @description Holds the visible log and the longer-lived chat transcript.
 */
// --- Logic Section ---

import { create } from 'zustand';
import { Message } from '../types';
import { retainLatestRoomHeading } from '../utils/stickyRoomName';

interface MessageStore {
    user: Message[];
    latestUserRoomHeading: Message | null;
    spectate: Message[];
    userChat: Message[];
    spectateChat: Message[];
    setUserMessages: (fn: (prev: Message[]) => Message[]) => void;
    setSpectateMessages: (fn: (prev: Message[]) => Message[]) => void;
    addUserChatMessage: (message: Message) => void;
    addSpectateChatMessage: (message: Message) => void;
    clearUserMessages: () => void;
    clearSpectateMessages: () => void;
}

export const useMessageStore = create<MessageStore>((set) => ({
    user: [],
    latestUserRoomHeading: null,
    spectate: [],
    userChat: [],
    spectateChat: [],
    setUserMessages: (fn) => set(s => {
        const user = fn(s.user);
        return { user, latestUserRoomHeading: retainLatestRoomHeading(s.user, user, s.latestUserRoomHeading) };
    }),
    setSpectateMessages: (fn) => set(s => ({ spectate: fn(s.spectate) })),
    addUserChatMessage: (message) => set(s => s.userChat.some(existing => existing.id === message.id)
        ? s
        : { userChat: [...s.userChat, message] }),
    addSpectateChatMessage: (message) => set(s => s.spectateChat.some(existing => existing.id === message.id)
        ? s
        : { spectateChat: [...s.spectateChat, message] }),
    clearUserMessages: () => set({ user: [], latestUserRoomHeading: null }),
    clearSpectateMessages: () => set({ spectate: [] }),
}));

if (typeof window !== 'undefined') {
    (window as any).__MESSAGE_STORE__ = useMessageStore;
}
