// @vitest-environment jsdom
/** @file useMobileFleePad.test.tsx - Empty retreat cells cancel a held command. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMobileFleePad } from './useMobileFleePad';

// --- Held-grid selection ---
afterEach(cleanup);
it('does not execute the previously hovered command after moving to an empty cell', () => {
    const execute = vi.fn();
    const { result } = renderHook(() => useMobileFleePad(execute, vi.fn()));
    const grid = document.createElement('div'); grid.className = 'mobile-terminal-observe-grid';
    const command = document.createElement('div'); command.dataset.fleeCommand = 'escape'; grid.append(command);
    let hit: Element = command;
    document.elementFromPoint = () => hit;
    const move = () => { const event = new MouseEvent('pointermove'); Object.defineProperty(event, 'isPrimary', { value: true }); window.dispatchEvent(event); };
    act(() => result.current.begin());
    act(move);
    expect(result.current.active).toBe('escape');
    hit = grid;
    act(move);
    expect(result.current.active).toBeNull();
    act(() => result.current.end(false));
    expect(execute).not.toHaveBeenCalled();
});
