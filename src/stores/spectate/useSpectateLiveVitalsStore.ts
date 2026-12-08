/**
 * @file useSpectateLiveVitalsStore.ts
 * @description Live ingest store for raw spectated character vitals.
 */

import { create } from 'zustand';
import { gmcpBus } from '../../events/gmcpBus';
import {
    VitalsState,
    initialVitalsState,
    createVitalsActions
} from '../slices/vitalsSlice';

export type SpectateLiveVitalsStore = VitalsState;

// --- Logic Section ---

const initialSpectateLiveVitalsState = {
    ...initialVitalsState,
    gmcpVitals: {
        ...initialVitalsState.gmcpVitals,
        hp: 0,
        maxHp: 0,
        mana: 0,
        maxMana: 0,
        move: 0,
        maxMove: 0
    }
};

export const useSpectateLiveVitalsStore = create<SpectateLiveVitalsStore>((set, get) => ({
    ...initialSpectateLiveVitalsState,
    ...createVitalsActions(set, get)
}));

export const getSpectateLiveVitals = () => useSpectateLiveVitalsStore.getState();

export const resetSpectateLiveVitals = () => {
    useSpectateLiveVitalsStore.setState(initialSpectateLiveVitalsState);
};

const isRecord = (data: unknown): data is Record<string, unknown> =>
    !!data && typeof data === 'object';

const isSnooped = (data: unknown) =>
    isRecord(data) && (!!data.isSnooped || !!data.spectating);

// --- Logic Section ---

gmcpBus.on('Char.Vitals', (data) => {
    if (!isSnooped(data)) return;
    getSpectateLiveVitals().applyCharVitals(data);
});

gmcpBus.on('Char.Name', (data) => {
    if (!isSnooped(data)) return;
    const name = data.data || null;
    if (name) getSpectateLiveVitals().setCharacterName(name);
});

gmcpBus.on('Char.Info', (data) => {
    if (!isSnooped(data)) return;
    getSpectateLiveVitals().applyCharInfo(data);
});
