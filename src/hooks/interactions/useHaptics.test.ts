// @vitest-environment jsdom
/** @file useHaptics.test.ts - Rapid input feedback. */
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { pulseCombat, useHaptics, useMovementFeedback } from './useHaptics';

// --- Rapid presses ---
it('requests one immediate pulse per press without trailing timers', () => {
    const vibrate = vi.fn();
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { vibrate });
    try {
        const { result } = renderHook(useHaptics);
        for (let i = 1; i <= 10; i++) {
            result.current.triggerHaptic(15);
            expect(vibrate).toHaveBeenCalledTimes(i);
            expect(vibrate).toHaveBeenLastCalledWith(12);
            vi.advanceTimersByTime(35);
        }
        vi.advanceTimersByTime(200);
        expect(vibrate).toHaveBeenCalledTimes(10);
    } finally {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    }
});

// --- Overlapping taps and rejected touch-down feedback ---
it('keeps simultaneous D-pad touches separate and retries only rejected pulses', () => {
    const pad = document.createElement('div');
    const buttons = ['n', 'e'].map(name => {
        const button = document.createElement('button');
        button.className = 'movement-pad-cell pad-' + name;
        pad.appendChild(button);
        return button;
    });
    document.body.appendChild(pad);
    const pulse = vi.fn(() => true);
    const ref = { current: pad };
    const { result, unmount } = renderHook(() => useMovementFeedback(ref, pulse));
    const touch = (type: string, id: number) => buttons[id].dispatchEvent(Object.assign(
        new Event(type, { bubbles: true }), { pointerId: id, pointerType: 'touch', button: 0 }));
    const activate = (id: number) => result.current.onActivate({
        currentTarget: buttons[id], detail: 1, nativeEvent: { pointerId: id },
    } as unknown as React.MouseEvent<HTMLButtonElement>);
    try {
        touch('pointerdown', 0);
        touch('pointerdown', 1);
        expect(pulse).toHaveBeenCalledTimes(2);
        touch('pointerup', 0); activate(0);
        touch('pointerup', 1); activate(1);
        expect(pulse).toHaveBeenCalledTimes(2);
        pulse.mockReturnValueOnce(false);
        touch('pointerdown', 0); touch('pointerup', 0); activate(0);
        expect(pulse).toHaveBeenCalledTimes(4);
        touch('pointerdown', 1); touch('pointercancel', 1);
        expect(pulse).toHaveBeenCalledTimes(5);
    } finally {
        unmount();
        pad.remove();
    }
});

it('does not allow combat feedback to interrupt manual taps', () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate });
    try {
        const { result } = renderHook(useHaptics);
        result.current.triggerHaptic(15);
        pulseCombat();
        expect(vibrate).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
});
