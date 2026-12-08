/** @file useCommandRecoveryStore.ts — Tracks a typed command until the game rejects it. */
import { create } from 'zustand';

// --- State Section ---
interface PendingCommand {
    command: string;
    sentAt: number;
}

interface CommandRecoveryState {
    pending: PendingCommand | null;
    rejectedCommand: string | null;
    rejectionReply: string;
    finishPendingCommand: () => void;
    trackCommand: (command: string) => void;
    rejectPendingCommand: (reply: string) => string | null;
    clearRejectedCommand: () => void;
    clear: () => void;
}

// --- Store Section ---
export const useCommandRecoveryStore = create<CommandRecoveryState>((set, get) => ({
    pending: null,
    rejectedCommand: null,
    rejectionReply: '',
    finishPendingCommand: () => { if (get().pending) set({ pending: null }); },
    trackCommand: command => set({
        pending: { command, sentAt: Date.now() },
        rejectedCommand: null
    }),
    rejectPendingCommand: reply => {
        const pending = get().pending;
        if (!pending) return null;
        set({ pending: null, rejectedCommand: null });
        if (Date.now() - pending.sentAt > 15_000) return null;
        set({ rejectedCommand: pending.command, rejectionReply: reply });
        return pending.command;
    },
    clearRejectedCommand: () => set({ rejectedCommand: null }),
    clear: () => set({ pending: null, rejectedCommand: null })
}));
