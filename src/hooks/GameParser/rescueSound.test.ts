/** @file rescueSound.test.ts — Rescue audio routing for player and spectated output. */
import { expect, it, vi } from 'vitest';
import { playRescueMessageSound } from './rescueSound';

// --- Logic Section ---
it('routes rescue messages through the appropriate audio stream', () => {
    const player = vi.fn();
    const spectate = vi.fn();
    const text = 'You are rescued by Rhekt, you are confused!';
    playRescueMessageSound(text, false, false, player, spectate);
    expect(player).toHaveBeenCalledExactlyOnceWith('rescue');
    playRescueMessageSound(text, true, true, player, spectate);
    expect(spectate).toHaveBeenCalledExactlyOnceWith('rescue');
    playRescueMessageSound(text, true, false, player, spectate);
    playRescueMessageSound('Rhekt rescues a horse.', false, false, player, spectate);
    expect(player).toHaveBeenCalledTimes(1);
    expect(spectate).toHaveBeenCalledTimes(1);
});
