/** @file terminalAbilitySuggestions.test.ts - Control and group healing suggestions. */
import { describe, expect, it } from 'vitest';
import type { GroupMember } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { createButton } from './buttonFactory';
import { MOBILE_TERMINAL_ALL_FAMILIES, MOBILE_TERMINAL_TILES, createMobileTerminalTileButton } from './mobileTerminalDeck';
import { buildFixedTerminalTiles } from './mobileTerminalFixedTiles';
import { buildSuggestedTerminalTiles } from './mobileTerminalSuggested';
import { getHurtGroupHealing } from './terminalGroupHealing';
import { getTerminalAbilityGroup } from './mobileTerminalVerbGroups';
import { isMobileCommandTargetless } from './mobileCommandTiles';
import { getTiredGroupMoves } from './terminalGroupMoves';

// --- Contextual ability suggestions ---
const spell = (name: string) => createButton({ id: name, label: name, command: `cast '${name}' %n`, setId: 'Mage' });
const base = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'spells')!;
const spells = [spell('sleep'), spell('blindness'), spell('control weather'), spell('block door'), spell('cure light')];
const tile = { ...base, commands: spells, button: createMobileTerminalTileButton(base, spells) };
const npc = (name: string): CommandActionTargetEntry => ({ id: name, label: name, keyword: name, context: name, category: 'cat-enemy', group: 'npcs', scope: 'room' });
const suggestions = (entries: CommandActionTargetEntry[], currentTarget?: string, groupHealTarget?: CommandActionTargetEntry) =>
    buildSuggestedTerminalTiles({ tiles: [tile], entries, currentTarget, inCombat: false, atShop: false, atPractice: false, groupCount: 0, groupHealNeeded: Boolean(groupHealTarget), groupHealTarget });

describe('contextual control and healing', () => {
    it('keeps the fixed tiles in the same order as circumstances change and prunes empty tiles', () => {
        const fightCmd = createButton({ id: 'hit', label: 'hit', command: 'hit %n', setId: 'Combat' });
        const blinkSpells = [...spells, spell('teleport'), spell('locate life')];
        const tiles = MOBILE_TERMINAL_ALL_FAMILIES.map(spec => {
            const cmds = spec.id === 'spells' ? blinkSpells : spec.id === 'fight' ? [fightCmd] : [];
            return { ...spec, commands: cmds, button: createMobileTerminalTileButton(spec, cmds) };
        });
        const empty = buildFixedTerminalTiles(tiles, [], []);
        const active = buildFixedTerminalTiles(tiles, suggestions([npc('orc')]), [npc('orc')]);
        expect(empty.map(entry => entry.suggestedLabel)).toEqual(['Attack', 'Damage', 'Control', 'Use', 'Health', 'Portkeys', 'Protect', 'Mount']);
        expect(active.map(entry => entry.suggestedKey)).toEqual(empty.map(entry => entry.suggestedKey));
        expect(empty.find(entry => entry.suggestedKey === 'fixed-control')?.commands.some(command => command.command === 'order followers')).toBe(true);
        const combat = buildFixedTerminalTiles(tiles, [], [npc('orc')]);
        expect(combat.find(entry => entry.suggestedKey === 'fixed-fight')?.suggestedTarget).toBeUndefined();
        expect(combat.find(entry => entry.suggestedKey === 'fixed-control')?.suggestedTarget).toBeUndefined();
        expect(buildFixedTerminalTiles(tiles, [], [npc('orc')], 'orc').find(entry => entry.suggestedKey === 'fixed-fight')?.suggestedTarget?.keyword).toBe('orc');
    });
    it('points control at the selected local enemy and keeps control spells on swipes', () => {
        const control = suggestions([npc('orc'), npc('troll')], 'troll').find(entry => entry.suggestedKey === 'sug-control');
        expect(control?.suggestedCommand.label).toBe('blindness');
        expect(control?.suggestedTarget?.context).toBe('troll');
        expect(Object.values(control?.button.swipeCommands || {})).toEqual(["cast 'sleep' %n", 'order followers']);
        const command = control?.commands.find(entry => entry.label === 'Command');
        expect(command && getTerminalAbilityGroup(command).id).toBe('control');
        expect(command && isMobileCommandTargetless(command)).toBe(true);
        expect(suggestions([], undefined).some(entry => entry.suggestedKey === 'sug-control')).toBe(false);
    });
    it('suggests healing the hurt local groupmate', () => {
        const ally = { ...npc('friend'), category: 'cat-ally', group: 'players' as const };
        const member = { id: 'friend', name: 'friend', hp: 'hurt' } as GroupMember;
        const group = getHurtGroupHealing([member], [ally], 'self');
        expect(group.needed).toBe(true);
        const heal = suggestions([ally], undefined, group.target).find(entry => entry.suggestedKey === 'sug-heal');
        expect(heal?.suggestedCommand.label).toBe('cure light');
        expect(heal?.suggestedTarget?.id).toBe('friend');
        expect(getHurtGroupHealing([{ ...member, hp: 'fine' }], [ally], 'self').needed).toBe(false);
    });
    it('suggests briskness for a healthy groupmate with tired moves', () => {
        const ally = { ...npc('friend'), category: 'cat-ally', group: 'players' as const };
        const member = { id: 'friend', name: 'friend', hp: 'healthy', 'mp-string': 'tired' } as GroupMember;
        const group = getTiredGroupMoves([member], [ally], 'self');
        const brisk = spell('breath of briskness');
        const spellTile = { ...tile, commands: [...tile.commands, brisk] };
        const result = buildSuggestedTerminalTiles({ tiles: [spellTile], entries: [ally], inCombat: true, atShop: false, atPractice: false, groupCount: 1, groupMovesNeeded: group.needed, groupMovesTarget: group.target });
        const buff = result.find(entry => entry.suggestedKey === 'sug-moves');
        expect(buff?.suggestedCommand.label).toBe('breath of briskness');
        expect(buff?.suggestedTarget?.id).toBe('friend');
        expect(getTiredGroupMoves([{ ...member, 'mp-string': 'rested' }], [ally], 'self').needed).toBe(false);
    });
});
