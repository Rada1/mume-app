/** @file MobileTerminalLookSheet.test.ts - Observe pad commands and single-fire release. */
import { describe, expect, it } from 'vitest';
import { OBSERVE_PAD_VERBS, getObserveReleaseCommand, getObserveVerb } from './MobileTerminalLookSheet';

// --- Look release regression ---
describe('Observe pad', () => {
    it('excludes Scan and retains Look at the center', () => {
        expect(OBSERVE_PAD_VERBS.map(v => v.cmd)).not.toContain('scan');
        expect(getObserveVerb('look').gridArea).toBe('2 / 2');
        expect(OBSERVE_PAD_VERBS.map(v => v.cmd)).toEqual(expect.arrayContaining(['flush', 'reveal']));
        expect(OBSERVE_PAD_VERBS.map(v => v.cmd)).not.toContain('look in');
    });
    it('runs every selected command on release, but never duplicates target execution or cancellation', () => {
        for (const verb of OBSERVE_PAD_VERBS) {
            expect(getObserveReleaseCommand(verb.id, false, false)).toBe(`${verb.cmd}${verb.id === 'flush' || verb.id === 'reveal' ? ' quick' : ''}`);
            expect(getObserveReleaseCommand(verb.id, true, false)).toBeNull();
            expect(getObserveReleaseCommand(verb.id, false, true)).toBeNull();
        }
    });
});
