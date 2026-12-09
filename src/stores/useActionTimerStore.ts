/**
 * @file useActionTimerStore.ts
 * @description Stores state for active spell casting and physical action progress timers.
 */

import { create } from 'zustand';
import { useVitalsStore } from './useVitalsStore';

export interface ActionTimer {
    id: string;
    name: string;      // e.g., "Casting: Bless" or "Bandaging"
    startedAt: number;
    durationMs: number; // visual reference scale (default 4000ms)
    type: 'spell' | 'skill' | 'general';
    isFinished: boolean;
    isInterrupted: boolean;
    finishedAt: number | null;
    elapsedMs: number | null;
}

interface ActionTimerState {
    activeTimer: ActionTimer | null;
    recentCommand: { text: string; sentAt: number } | null;
    busyCommand: string | null;
    recordBusyCommand: (command: string) => void;
    pendingAction: { name: string; type: 'spell' | 'skill' | 'general'; sentAt: number } | null;
    setPendingAction: (name: string, type: 'spell' | 'skill' | 'general') => void;
    startTimer: (name: string, type: 'spell' | 'skill' | 'general', referenceDuration?: number) => void;
    completeTimer: (isInterrupted?: boolean) => void;
    cancelTimer: () => void;
    clearPending: () => void;
}

// --- Logic Section ---

export const useActionTimerStore = create<ActionTimerState>((set) => ({
    activeTimer: null,
    recentCommand: null,
    busyCommand: null,
    pendingAction: null,

    recordBusyCommand: (command) => {
        const text = command.trim();
        if (text && !useVitalsStore.getState().conditions?.waiting) {
            set({ recentCommand: { text, sentAt: Date.now() } });
        }
    },

    setPendingAction: (name, type) => set({ 
        pendingAction: { name, type, sentAt: Date.now() } 
    }),

    startTimer: (name, type, referenceDuration = 10000) => set({
        activeTimer: {
            id: `action-${Date.now()}`,
            name,
            startedAt: Date.now(),
            durationMs: referenceDuration,
            type,
            isFinished: false,
            isInterrupted: false,
            finishedAt: null,
            elapsedMs: null
        },
        pendingAction: null
    }),

    completeTimer: (isInterrupted = false) => set((state) => {
        if (!state.activeTimer || state.activeTimer.isFinished) return {};
        const elapsed = Date.now() - state.activeTimer.startedAt;
        return {
            activeTimer: {
                ...state.activeTimer,
                isFinished: true,
                isInterrupted,
                finishedAt: Date.now(),
                elapsedMs: elapsed
            }
        };
    }),

    cancelTimer: () => set({ activeTimer: null }),
    clearPending: () => set({ pendingAction: null })
}));

// --- Subscription Section ---

// Subscribe to vitals store changes to complete timers when the player exits the waiting state.
let lastWaiting: boolean | undefined = undefined;
const PENDING_WAIT_MS = 6000;

useVitalsStore.subscribe((state) => {
    const waiting = state.conditions?.waiting;
    if (waiting !== lastWaiting) {
        const prevWaiting = lastWaiting;
        lastWaiting = waiting;
        if (waiting === true && prevWaiting !== true) {
            const actionStore = useActionTimerStore.getState();
            const recent = actionStore.recentCommand;
            useActionTimerStore.setState({
                busyCommand: recent && Date.now() - recent.sentAt < PENDING_WAIT_MS ? recent.text : null,
                recentCommand: null
            });
            const pending = actionStore.pendingAction;
            if (pending && Date.now() - pending.sentAt < PENDING_WAIT_MS) {
                actionStore.startTimer(pending.name, pending.type);
            }
        }
        
        if (prevWaiting === true && waiting === false) {
            useActionTimerStore.setState({ busyCommand: null, recentCommand: null });
            const active = useActionTimerStore.getState().activeTimer;
            if (active && !active.isFinished) {
                console.log('[ActionTimer] Player exited waiting state. Completing timer.');
                useActionTimerStore.getState().completeTimer(false);
            }
        }
    }
});
