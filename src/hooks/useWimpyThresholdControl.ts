/**
 * @file useWimpyThresholdControl.ts
 * @description Cycles the player's automatic flee HP threshold.
 */

// --- Logic Section ---
import { useCallback, useEffect, useState } from 'react';
import { useCommandDispatch } from '../context/GameContext';
import { useActiveVital } from '../stores/useActiveGameState';
import { useModeStore } from '../stores/useModeStore';
import { getNextWimpyPreset } from '../components/HUD/thisIsYouHelpers';

// --- Hook Section ---
export const useWimpyThresholdControl = (): {
    value: number | null;
    canChange: boolean;
    changeThreshold: () => void;
} => {
    const { executeCommand, triggerHaptic } = useCommandDispatch();
    const isSpectateMode = useModeStore(state => state.isSpectating);
    const wimpy = useActiveVital(state => state.wimpy ?? null);
    const maxHp = useActiveVital(state => state.maxHp ?? 0);
    const [displayValue, setDisplayValue] = useState<number | null>(wimpy);

    useEffect(() => {
        setDisplayValue(wimpy);
    }, [wimpy]);

    const canChange = !isSpectateMode && maxHp > 0;
    const changeThreshold = useCallback(() => {
        if (!canChange) return;
        const nextPreset = getNextWimpyPreset(displayValue ?? 0, maxHp);
        if (!nextPreset) return;
        setDisplayValue(nextPreset.value);
        triggerHaptic(15);
        executeCommand(nextPreset.value === 0
            ? 'cha wimpy 0'
            : `change wimpy ${nextPreset.value}`);
    }, [canChange, displayValue, executeCommand, triggerHaptic, maxHp]);

    return { value: displayValue, canChange, changeThreshold };
};
