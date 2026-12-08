import { create } from 'zustand';
import { GmcpCharVitals, CombatHealthStatus, WeatherType, GmcpCharInfo } from '../types';
import { gmcpBus } from '../events/gmcpBus';
import { useModeStore } from './useModeStore';
import { VitalsState, initialVitalsState, createVitalsActions } from './slices/vitalsSlice';
import { setGlobalCommandTarget } from '../utils/commandTargetMemory';
import { useAutomaticTargetStore } from './useAutomaticTargetStore';
import { unchangedVitalsUpdate } from './slices/vitalsUpdate';

export type VitalsStore = VitalsState;

export const useVitalsStore = create<VitalsStore>((set, get) => ({
    ...initialVitalsState,
    ...createVitalsActions(set, get),
    // Extra actions that might not be in slice but used by main store
    setTarget: (target: string | null) => {
        setGlobalCommandTarget(target);
        if (target) useAutomaticTargetStore.getState().setEnabled(false);
        else useAutomaticTargetStore.getState().setTarget(null);
        set(state => unchangedVitalsUpdate(state, { target }));
    },
    setActivePrompt: (activePrompt: VitalsState['activePrompt']) => set(state => unchangedVitalsUpdate(state, { activePrompt })),
    setStats: (statsUpdate: Parameters<VitalsState['setStats']>[0]) => {
        set(state => {
            const next = typeof statsUpdate === 'function' ? statsUpdate(state) : statsUpdate;
            if (typeof next !== 'object' || next === null) return state;
            return unchangedVitalsUpdate(state, next);
        });
    },
}));

export const getVitals = () => useVitalsStore.getState();

gmcpBus.on('Char.Vitals', (data) => {
    if ((data as any).isSnooped) return;
    getVitals().applyCharVitals(data);
});

gmcpBus.on('Char.Info', (data) => {
    if ((data as any).isSnooped) return;
    getVitals().applyCharInfo(data);
});
