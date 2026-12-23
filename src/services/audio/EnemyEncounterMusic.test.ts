// @vitest-environment jsdom
/** @file EnemyEncounterMusic.test.ts — Encounter hold, fading and playback continuity. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnemyEncounterMusic } from './EnemyEncounterMusic';
import { isEnemyPlayer } from '../../hooks/useEnemyEncounterMusic';

// --- Logic Section ---
afterEach(() => vi.useRealTimers());
describe('enemy encounter music', () => {
    it('only recognizes confirmed enemy players', () => {
        expect(isEnemyPlayer({ type: 'enemy' })).toBe(true);
        expect(isEnemyPlayer({ type: 'enemy', pc: false })).toBe(false);
        expect(isEnemyPlayer({ type: 'npc' })).toBe(false);
    });
    it('holds after sighting, fades, and resumes without resetting position', () => {
        vi.useFakeTimers();
        let paused = true;
        const audio = { volume: 0, loop: false, currentTime: 31,
            get paused() { return paused; },
            play: vi.fn(() => { paused = false; return Promise.resolve(); }),
            pause: vi.fn(() => { paused = true; }) } as unknown as HTMLAudioElement;
        const music = new EnemyEncounterMusic(audio);
        music.setVolume(0.5);
        music.setPresence(true, true);
        vi.advanceTimersByTime(800);
        expect(audio.volume).toBeCloseTo(0.5);
        music.setPresence(false, true);
        vi.advanceTimersByTime(5000);
        expect(audio.volume).toBeCloseTo(0.5);
        vi.advanceTimersByTime(800);
        expect(audio.pause).toHaveBeenCalledTimes(1);
        music.setPresence(true, true);
        vi.advanceTimersByTime(800);
        expect(audio.currentTime).toBe(31);
        expect(audio.volume).toBeCloseTo(0.5);
        music.dispose();
    });
    it('signals playback only after it starts and restores the mix after fading', async () => {
        vi.useFakeTimers();
        let paused = true;
        const notify = vi.fn();
        const audio = { volume: 0, loop: false, get paused() { return paused; },
            play: vi.fn(() => { paused = false; return Promise.resolve(); }),
            pause: vi.fn(() => { paused = true; }) } as unknown as HTMLAudioElement;
        const music = new EnemyEncounterMusic(audio, notify);
        music.setVolume(0.5);
        music.setPresence(true, true);
        await Promise.resolve();
        expect(notify).toHaveBeenLastCalledWith(true);
        music.setPresence(false, true);
        vi.advanceTimersByTime(5799);
        expect(notify).toHaveBeenLastCalledWith(true);
        vi.advanceTimersByTime(1);
        expect(notify).toHaveBeenLastCalledWith(false);
        music.dispose();
    });
});
