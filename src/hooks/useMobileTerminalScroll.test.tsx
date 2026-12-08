/** @file useMobileTerminalScroll.test.tsx - Row hold and normal tap remain independent. */
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useMultiTouchDragScroll } from './useMobileTerminalScroll';

// --- Gesture regression ---
it('selects a held row, releases once, and preserves short taps', () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const tap = vi.fn(), start = vi.fn(), end = vi.fn();
    const Harness = () => {
        const handlers = useMultiTouchDragScroll(tap, { canHold: () => true, onStart: start, onHover: vi.fn(), onEnd: end });
        return <div {...handlers}><button className="mobile-terminal-row">Smile</button></div>;
    };
    const pointer = (type: string) => {
        const event = new MouseEvent(type, { bubbles: true, button: 0 });
        Object.defineProperty(event, 'pointerId', { value: 1 });
        host.querySelector('button')!.dispatchEvent(event);
    };
    try {
        act(() => root.render(<Harness/>));
        act(() => { pointer('pointerdown'); vi.advanceTimersByTime(280); });
        expect(start).toHaveBeenCalledTimes(1);
        act(() => pointer('pointerup'));
        expect(end).toHaveBeenCalledTimes(1);
        expect(tap).not.toHaveBeenCalled();
        act(() => { pointer('pointerdown'); pointer('pointerup'); });
        expect(tap).toHaveBeenCalledTimes(1);
        act(() => { pointer('pointerdown'); vi.advanceTimersByTime(280); pointer('pointercancel'); });
        expect(end.mock.calls[1][1]).toBe(true);
        expect(tap).toHaveBeenCalledTimes(1);
    } finally {
        act(() => root.unmount()); host.remove(); vi.useRealTimers();
    }
});

it('lets primary keyboard-opening taps reach the native click handler', () => {
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host); const pointerTap = vi.fn(), click = vi.fn();
    const Harness = () => <div {...useMultiTouchDragScroll(pointerTap, undefined, true)}>
        <button className="mobile-terminal-row" onClick={click}>Tell</button></div>;
    try {
        act(() => root.render(<Harness/>));
        const button = host.querySelector('button')!;
        for (const type of ['pointerdown', 'pointerup']) {
            const event = new MouseEvent(type, { bubbles: true, button: 0 });
            Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
            act(() => button.dispatchEvent(event));
        }
        act(() => button.click());
        expect(pointerTap).not.toHaveBeenCalled();
        expect(click).toHaveBeenCalledTimes(1);
    } finally { act(() => root.unmount()); host.remove(); }
});
