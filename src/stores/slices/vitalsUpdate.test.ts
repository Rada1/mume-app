/** @file vitalsUpdate.test.ts - Duplicate vitals packets must not notify subscribers. */
import { create } from 'zustand';
import { describe, expect, it, vi } from 'vitest';
import { createVitalsActions, initialVitalsState, type VitalsState } from './vitalsSlice';

// --- Regression Section ---
const makeStore = () => create<VitalsState>((set, get) => ({ ...initialVitalsState, ...createVitalsActions(set, get) }));
describe('vitals publication', () => {
    it('skips duplicate GMCP vitals and preserves nested references', () => {
        const store = makeStore();
        const notify = vi.fn();
        store.subscribe(notify);
        store.getState().applyCharVitals({ hp: 80, mana: 20 });
        const first = store.getState();
        store.getState().applyCharVitals({ hp: 80, mana: 20 });
        expect(store.getState()).toBe(first);
        expect(notify).toHaveBeenCalledTimes(1);
        store.getState().applyCharVitals({ hp: 79 });
        expect(store.getState().hp).toBe(79);
        expect(store.getState().gmcpVitals.hp).toBe(79);
        expect(store.getState().characterInfo).toBe(first.characterInfo);
        expect(notify).toHaveBeenCalledTimes(2);
    });
    it('skips duplicate scalar setters and character metadata', () => {
        const store = makeStore();
        const notify = vi.fn();
        store.subscribe(notify);
        store.getState().setPosition('standing');
        store.getState().setCharacterInfo({ xp: 0 });
        store.getState().setVitals({ mana: 100 });
        expect(notify).not.toHaveBeenCalled();
        store.getState().setCharacterInfo({ xp: 20 });
        expect(store.getState().characterInfo.xp).toBe(20);
        expect(notify).toHaveBeenCalledTimes(1);
    });
});
