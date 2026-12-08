/** @file useScavengeLootSlotStore.ts - Live host for the shared room loot panel in Scavenge. */
import { create } from 'zustand';

// --- Transient picker host ---
type LootMode = 'all' | 'valuables' | 'butcher';
interface ScavengeState {
    slot: HTMLElement | null; setSlot: (slot: HTMLElement | null) => void;
    toMount: boolean; setToMount: (value: boolean) => void;
    mode: LootMode; setMode: (mode: LootMode) => void;
    loot: ((mode: LootMode, target?: string) => void) | null;
    sell: (() => void) | null;
    setActions: (loot: ScavengeState['loot'], sell: ScavengeState['sell']) => void;
}
export const useScavengeLootSlotStore = create<ScavengeState>(set => ({
    slot: null,
    setSlot: slot => set(state => state.slot === slot ? state : { slot }),
    toMount: true, setToMount: toMount => set({ toMount }),
    mode: 'valuables', setMode: mode => set({ mode }),
    loot: null, sell: null, setActions: (loot, sell) => set({ loot, sell }),
}));
