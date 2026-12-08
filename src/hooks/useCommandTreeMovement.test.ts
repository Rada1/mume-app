/** @file useCommandTreeMovement.test.ts - Follower prefix on mobile movement commands. */
import { afterEach, expect, it, vi } from 'vitest';
import type { useCommandTreeController } from './useCommandTreeController';
import { useCommandTreeMovement } from './useCommandTreeMovement';
import { useTacticalCommandPrefixStore } from '../stores/useTacticalCommandPrefixStore';

// --- Movement command prefix ---
afterEach(() => useTacticalCommandPrefixStore.getState().clearPrefix());
it('applies the follower prefix to flee once', () => {
    const executeCommand = vi.fn();
    const controller = { game: { gameState: 'playing', isSpectateMode: false, executeCommand }, isHelpMode: false } as unknown as ReturnType<typeof useCommandTreeController>;
    const movement = useCommandTreeMovement(controller);
    useTacticalCommandPrefixStore.getState().armFollowers();
    movement.move('flee');
    movement.move('n');
    expect(executeCommand.mock.calls.map(call => call[0])).toEqual(['order followers flee', 'n']);
});
