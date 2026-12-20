// @vitest-environment jsdom
/** @file Check that movement controls only follow relevant active vitals. */
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useModeStore } from '../stores/useModeStore';
import { useVitalsStore } from '../stores/useVitalsStore';
import { useSpectateVitalsStore } from '../stores/spectate/useSpectateVitalsStore';
import { useReplayVitalsStore } from '../stores/replay/useReplayVitalsStore';
import { useWimpyThresholdControl } from './useWimpyThresholdControl';

// --- Live, spectate and replay ---
vi.mock('../context/GameContext', () => ({ useCommandDispatch: () => ({
    executeCommand: vi.fn(), triggerHaptic: vi.fn(),
}) }));

it('ignores HP changes but follows the selected session and respects spectate mode', () => {
    const live = useVitalsStore.getState();
    const spectate = useSpectateVitalsStore.getState();
    const replay = useReplayVitalsStore.getState();
    const mode = useModeStore.getState();
    useModeStore.setState({ mode: 'live', isSpectating: false });
    useVitalsStore.setState({ maxHp: 100, wimpy: 10 });
    let renders = 0;
    const { result, unmount } = renderHook(() => {
        renders++;
        return useWimpyThresholdControl();
    });
    try {
        const initial = renders;
        act(() => {
            useVitalsStore.setState({ hp: 80 });
            useSpectateVitalsStore.setState({ wimpy: 20 });
            useReplayVitalsStore.setState({ wimpy: 30 });
        });
        expect(renders).toBe(initial);
        expect(result.current.value).toBe(10);
        act(() => { useVitalsStore.setState({ maxHp: 0 }); });
        expect(result.current.canChange).toBe(false);
        act(() => { useModeStore.setState({ isSpectating: true, activeView: 'target' }); });
        expect(result.current.value).toBe(20);
        expect(result.current.canChange).toBe(false);
        act(() => { useModeStore.setState({ mode: 'scrubbing' }); });
        expect(result.current.value).toBe(30);
        act(() => { useModeStore.setState({ mode: 'live', activeView: 'self' }); });
        expect(result.current.value).toBe(10);
    } finally {
        unmount();
        useVitalsStore.setState(live);
        useSpectateVitalsStore.setState(spectate);
        useReplayVitalsStore.setState(replay);
        useModeStore.setState(mode);
    }
});
