// @vitest-environment jsdom
/**
 * @file useStatParser.test.ts
 * @description Regression tests for compact prompt-stat responses.
 */

import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useStatParser } from './useStatParser';
import { useUIStore } from '../../stores/useUIStore';

// --- Gold in stat output ---
it('updates the player and shop balance from stat, ignoring spectated gold', () => {
    const setCharacterInfo = vi.fn();
    const { result } = renderHook(() => useStatParser({
        setCharacterInfo, setStats: vi.fn(), setMood: vi.fn(), inCombatRef: { current: false },
        executeCommandRef: { current: vi.fn() }, capture: {} as import('../../types/capture').CaptureController,
    }));
    const line = 'Needed: 936,465 xp, 0 tp. Lauren: 1,772. Alert: normal.';
    result.current.parseGlobalStatus(line, line.toLowerCase());
    expect(setCharacterInfo).toHaveBeenCalledWith({ gold: 1772 });
    result.current.parseGlobalStatus('Gold: 14.', 'gold: 14.', false, true);
    expect(useUIStore.getState().shopBalance).toBe('1772 gold');
    expect(setCharacterInfo).toHaveBeenCalledTimes(1);
    result.current.parseGlobalStatus('Gold: 0.', 'gold: 0.');
    expect(setCharacterInfo).toHaveBeenLastCalledWith({ gold: 0 });
});

// --- Affect snapshot isolation ---
it('replaces stat spells without mixing self and snooped output', () => {
    const setCharacterInfo = vi.fn();
    const setSpectateStats = vi.fn();
    const { result } = renderHook(() => useStatParser({
        setCharacterInfo, setSpectateStats, setStats: vi.fn(), setMood: vi.fn(),
        inCombatRef: { current: false }, executeCommandRef: { current: vi.fn() },
        capture: {} as import('../../types/capture').CaptureController,
    }));
        const line = (text: string, snoop = false) => result.current.parseGlobalStatus(text, text.toLowerCase(), !snoop, snoop);
    line('Affected by:');
    line(' - shield (12)');
    line('Affected by:', true);
    line(' - poison', true);
    line(' - armour');
    expect(setCharacterInfo).toHaveBeenLastCalledWith({ affectedBy: ['shield', 'armour'] });
    expect(setSpectateStats.mock.calls.at(-1)?.[0]({ characterInfo: {} }).characterInfo.affectedBy).toEqual(['poison']);
    line('Affected by:');
    line('>');
    line('- unrelated');
    expect(setCharacterInfo).toHaveBeenLastCalledWith({ affectedBy: [] });
});

describe('useStatParser compact combat info', () => {
    it('routes snooped stat and compact info ratings to the spectatee only', () => {
        const setStats = vi.fn();
        const setMood = vi.fn();
        const setSpectateStats = vi.fn();
        const { result } = renderHook(() => useStatParser({
            setMood,
            setStats,
            setSpectateStats,
            setCharacterInfo: vi.fn(),
            inCombatRef: { current: false },
            executeCommandRef: { current: null },
            capture: {} as any
        }));

        const line = 'OB: 92%, DB: 23%, PB: 61%, Armour: 0%. Wimpy: 109. Mood: wimpy.';
        expect(result.current.parseGlobalStatus(line, line.toLowerCase(), false, true)).toBe(true);
        expect(setSpectateStats.mock.calls[0][0]()).toEqual({ ob: 92, db: 23, pb: 61, armour: 0, wimpy: 109 });
        expect(result.current.parseCompactCombatInfo('95 30 64 5', true)).toBe(true);
        expect(setSpectateStats.mock.calls[1][0]()).toEqual({ ob: 95, db: 30, pb: 64, armour: 5 });
        expect(setStats).not.toHaveBeenCalled();
        expect(setMood).not.toHaveBeenCalled();
    });

    it('accepts signed values with percent formatting from info', () => {
        let nextStats: Record<string, number> | undefined;
        const setStats = vi.fn((updater: (current: Record<string, number>) => Record<string, number>) => {
            nextStats = updater({});
        });
        const { result } = renderHook(() => useStatParser({
            setMood: vi.fn(),
            setStats: setStats as any,
            setCharacterInfo: vi.fn(),
            inCombatRef: { current: false },
            executeCommandRef: { current: null },
            capture: {} as any
        }));

        expect(result.current.parseCompactCombatInfo('-10% 23% 77% 1%')).toBe(true);
        expect(nextStats).toMatchObject({ ob: -10, db: 23, pb: 77, armour: 1 });
    });
});
