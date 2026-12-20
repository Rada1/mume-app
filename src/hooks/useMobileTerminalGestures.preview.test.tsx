// @vitest-environment jsdom
/** @file useMobileTerminalGestures.preview.test.tsx — Deck preview and hold transitions. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PointerEvent } from 'react';
import { createButton } from '../utils/buttonFactory';
import { MOBILE_TERMINAL_TILES, createMobileTerminalTileButton } from '../utils/mobileTerminalDeck';
import { useMobileTerminalGestures } from './useMobileTerminalGestures';

// --- Gesture fixture ---
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
function start() {
    vi.useFakeTimers();
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => null });
    const spec = MOBILE_TERMINAL_TILES.find(entry => entry.id === 'fight')!;
    const center = createButton({ id: 'hit', label: 'Hit', command: 'hit', setId: 'fight' });
    const up = createButton({ id: 'bash', label: 'Bash', command: 'bash', setId: 'fight' });
    const tile = { ...spec, commands: [center, up], button: createMobileTerminalTileButton(spec, [center, up]) };
    const execute = vi.fn();
    const haptic = vi.fn();
    const { result } = renderHook(() => useMobileTerminalGestures({
        tiles: [tile], getSwipeCommand: (_, dir) => dir === 'up' ? up : null,
        getTileTargets: () => [], getValidTargetsForCommand: () => [],
        onExecuteQuick: execute, onExecutePair: vi.fn(), haptic,
    }));
    const point = { pointerId: 3, clientX: 140, clientY: 240 };
    act(() => result.current.handlers(tile, { deckGrid: true }).onPointerDown({
        ...point, pointerType: 'touch', button: 0, currentTarget: document.createElement('button'),
    } as PointerEvent<HTMLButtonElement>));
    const send = (type: string, dy = 0) => act(() => {
        window.dispatchEvent(Object.assign(new Event(type), point, { clientY: point.clientY + dy }));
    });
    return { send, result, execute, up, haptic };
}

// --- Deck-only behavior ---
it('keeps a stationary hold open even with small pointer jitter', () => {
    const { send, result, execute } = start();
    act(() => vi.advanceTimersByTime(140));
    expect(result.current.activeSwipe?.previewGrid).toBe(true);
    act(() => vi.advanceTimersByTime(120));
    send('pointermove', 4);
    send('pointerup', 4);
    expect(result.current.openTileId).toBe('fight');
    expect(result.current.isHoldingPicker).toBe(false);
    expect(execute).not.toHaveBeenCalled();
});
it.each([40, 150])('uses the original touch origin after %i ms', delay => {
    const { send, result, execute, up } = start();
    act(() => vi.advanceTimersByTime(delay));
    send('pointermove', -25);
    expect(result.current.activeSwipe?.direction).toBe('up');
    expect(result.current.activeSwipe?.previewGrid).toBe(true);
    send('pointerup', -25);
    expect(execute).toHaveBeenCalledExactlyOnceWith(up, expect.anything(), 'fight');
});
it('dismisses the preview on pointer cancellation', () => {
    const { send, result, execute } = start();
    act(() => vi.advanceTimersByTime(150));
    send('pointercancel');
    expect(result.current.activeSwipe).toBeNull();
    expect(execute).not.toHaveBeenCalled();
});

it('acknowledges a quick touch once without mounting the preview or dispatching early', () => {
    const { send, result, execute, haptic } = start();
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(result.current.activeSwipe).toBeNull();
    expect(execute).not.toHaveBeenCalled();
    send('pointerup');
    act(() => vi.advanceTimersByTime(300));
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.current.activeSwipe).toBeNull();
});
