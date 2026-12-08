/** @file mobileTerminalMagicKeys.test.ts - Portkeys in the mobile ability picker. */
import { describe, expect, it } from 'vitest';
import { makeMagicKeyTarget, parseKeyedSpellCommand } from './magicKeyUtils';
import { getMobileTerminalMagicKeys } from './mobileTerminalMagicKeys';

// --- Shared destinations ---
describe('mobile portkey targets', () => {
    it.each(['teleport', 'portal', 'scry', 'watch room'])('supplies saved destinations for %s', spell => {
        const destination = makeMagicKeyTarget('abc123', 'Bree', 'locate');
        const targets = getMobileTerminalMagicKeys([destination]);
        expect(parseKeyedSpellCommand(`cast '${spell}' %n`)).not.toBeNull();
        expect(targets).toMatchObject([{ label: 'Bree', context: 'abc123' }]);
    });

    it('omits expired destinations', () => {
        const expired = { ...makeMagicKeyTarget('old', 'Old', 'locate'), expiresAt: Date.now() - 1 };
        expect(getMobileTerminalMagicKeys([expired])).toEqual([]);
    });
});
