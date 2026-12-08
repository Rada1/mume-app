/** @file locateLifeTargets.test.ts - Locate Life player and custom choices. */
import { describe, expect, it } from 'vitest';
import { createButton } from './buttonFactory';
import { isMobileCommandTargetless } from './mobileCommandTiles';
import { CUSTOM_LOCATE_LIFE_TARGET, getLocateLifeTargets, isLocateLifeCommand, isRemotePlayerSpellCommand } from './locateLifeTargets';

// --- Target choices ---
describe('Locate Life targets', () => {
    it('offers custom entry and online players', () => {
        const targets = getLocateLifeTargets(['Boba']);
        expect(targets[0].id).toBe(CUSTOM_LOCATE_LIFE_TARGET);
        expect(targets.some(target => target.context === 'Boba')).toBe(true);
    });
    it.each(["cast 'transfer'", "cast 'summon'", "cast 'locate life'"])('offers remote targets for %s', command => {
        expect(isRemotePlayerSpellCommand(command)).toBe(true);
        expect(isMobileCommandTargetless(createButton({ id: 'spell', label: 'Spell', command, setId: 'Mage' }))).toBe(false);
    });
    it('does not treat group transfer as a spell', () => { expect(isRemotePlayerSpellCommand('group transfer %n')).toBe(false); });
    it('supports selecting a target even though an argument is optional', () => {
        const command = "cast 'locate life'";
        expect(isLocateLifeCommand(command)).toBe(true);
        expect(isMobileCommandTargetless(createButton({ id: 'locate', label: 'Locate Life', command, setId: 'Mage' }))).toBe(false);
    });
});
