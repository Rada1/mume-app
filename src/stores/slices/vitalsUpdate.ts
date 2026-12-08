/** @file vitalsUpdate.ts - Preserve store identity for unchanged vitals packets. */
import { shallow } from 'zustand/shallow';
import type { VitalsState } from './vitalsSlice';

// --- Logic Section ---
export function unchangedVitalsUpdate(state: VitalsState, patch: Partial<VitalsState>): Partial<VitalsState> {
    const next = { ...patch };
    for (const key of ['characterInfo', 'gmcpVitals', 'conditions'] as const) {
        if (key in next && shallow(state[key], next[key])) {
            // Keep the previous nested reference, even when another field changes.
            delete next[key];
        }
    }
    return (Object.keys(next) as (keyof VitalsState)[]).every(key => Object.is(state[key], next[key]))
        ? state : next;
}
