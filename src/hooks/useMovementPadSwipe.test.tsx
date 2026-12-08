// @vitest-environment jsdom
/** @file useMovementPadSwipe.test.tsx - Swipe holds open targets without repeating commands. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type React from 'react';
import { useMovementPadSwipe } from './useMovementPadSwipe';

// --- Gesture checks ---
afterEach(() => { cleanup(); vi.useRealTimers(); });
it('opens and releases a held swipe without firing its quick action', () => {
    vi.useFakeTimers();
    const run = vi.fn(), hold = vi.fn(() => true), release = vi.fn();
    const { result } = renderHook(() => useMovementPadSwipe(run, vi.fn(), () => 'examine', undefined, hold, release));
    const button = document.createElement('button');
    button.className = 'movement-pad-cell pad-look';
    act(() => result.current.onPointerDownCapture({ button: 0, pointerId: 1, target: button, clientX: 0, clientY: 0 } as unknown as React.PointerEvent<HTMLDivElement>));
    const pointer = (type: string, x: number, y: number) => {
        const event = new MouseEvent(type, { clientX: x, clientY: y });
        Object.defineProperty(event, 'pointerId', { value: 1 });
        window.dispatchEvent(event);
    };
    act(() => pointer('pointermove', 0, -30));
    act(() => vi.advanceTimersByTime(220));
    expect(hold).toHaveBeenCalledWith('look', 'examine');
    document.elementFromPoint = () => null;
    act(() => pointer('pointerup', 0, -30));
    expect(release).toHaveBeenCalledWith(false);
    expect(run).not.toHaveBeenCalled();
});
