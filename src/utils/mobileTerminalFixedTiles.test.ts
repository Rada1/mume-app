/** @file mobileTerminalFixedTiles.test.ts — Swipe directions stay fixed when suggested center commands change. */
import { describe, expect, it } from 'vitest';
import { createButton } from './buttonFactory';
import { buildFixedTerminalTiles } from './mobileTerminalFixedTiles';
import { isCommandTreeOffensiveTargetAction } from './commandTreeCurrentTarget';
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import type { SuggestedTerminalTile } from './mobileTerminalSuggested';

describe('mobileTerminalFixedTiles', () => {
    it('keeps swipe directions fixed when a contextual suggestion changes the center command', () => {
        const missile = createButton({ id: 'sp-mm', label: 'Magic missile', command: "cast 'magic missile' %n", setId: 'Mage' });
        const fireball = createButton({ id: 'sp-fb', label: 'Fireball', command: "cast 'fireball' %n", setId: 'Mage' });
        const lightning = createButton({ id: 'sp-lb', label: 'Lightning bolt', command: "cast 'lightning bolt' %n", setId: 'Mage' });
        const spellsTile: MobileTerminalTile = {
            id: 'spells', label: 'Spells', accent: '#fff', groups: [0], preferred: "cast 'magic missile'",
            itemsHeader: 'Targets', commands: [missile, fireball, lightning], button: missile,
        };
        const baseFixed = buildFixedTerminalTiles([spellsTile], [], []);
        const baseDamage = baseFixed.find(t => t.suggestedKey === 'fixed-damage')!;

        const sugDamage: SuggestedTerminalTile = {
            ...spellsTile, suggestedKey: 'sug-damage', suggestedLabel: 'Damage', suggestedAccent: '#f87171',
            suggestedCommand: fireball,
        };
        const withSuggestion = buildFixedTerminalTiles([spellsTile], [sugDamage], []);
        const suggestedDamage = withSuggestion.find(t => t.suggestedKey === 'fixed-damage')!;

        expect(suggestedDamage.suggestedCommand.command).toBe(fireball.command);
        expect(suggestedDamage.button.swipeCommands).toEqual(baseDamage.button.swipeCommands);
    });

    it('classifies both damage and CC spells as offensive target actions', () => {
        const fireball = createButton({ id: 'sp-fb', label: 'Fireball', command: "cast 'fireball' %n", setId: 'Mage' });
        const sleep = createButton({ id: 'sp-sleep', label: 'Sleep', command: "cast 'sleep' %n", setId: 'Mage' });
        const blindness = createButton({ id: 'sp-blind', label: 'Blindness', command: "cast 'blindness' %n", setId: 'Mage' });
        const hold = createButton({ id: 'sp-hold', label: 'Hold', command: "cast 'hold' %n", setId: 'Mage' });

        expect(isCommandTreeOffensiveTargetAction(fireball)).toBe(true);
        expect(isCommandTreeOffensiveTargetAction(sleep)).toBe(true);
        expect(isCommandTreeOffensiveTargetAction(blindness)).toBe(true);
        expect(isCommandTreeOffensiveTargetAction(hold)).toBe(true);
    });

    it('includes Mount as a fixed tile and updates its command when riding', () => {
        const ride = createButton({ id: 'ride', label: 'Ride', command: 'ride %n', setId: 'Mounts' });
        const lead = createButton({ id: 'lead', label: 'Lead', command: 'lead', setId: 'Mounts' });
        const dismount = createButton({ id: 'dismount', label: 'Dismount', command: 'dismount', setId: 'Mounts' });
        const mountTile: MobileTerminalTile = {
            id: 'mount', label: 'Mount', accent: '#44ff70', groups: [1, 3], preferred: 'ride',
            itemsHeader: 'Mounts', commands: [ride, dismount], button: ride,
        };
        const baseFixed = buildFixedTerminalTiles([mountTile], [], []);
        expect(baseFixed.find(t => t.suggestedKey === 'fixed-mount')?.suggestedCommand.command).toBe('ride %n');

        const sugMount: SuggestedTerminalTile = {
            ...mountTile, commands: [ride, dismount, lead],
            suggestedKey: 'sug-mount', suggestedLabel: 'Mount', suggestedAccent: '#44ff70',
            suggestedCommand: lead,
        };
        const ridingMount = buildFixedTerminalTiles([mountTile], [sugMount], []).find(t => t.suggestedKey === 'fixed-mount');
        expect(ridingMount?.suggestedCommand.command).toBe('lead');
        expect(ridingMount?.commands.some(c => c.command === 'lead')).toBe(true);
    });
});
