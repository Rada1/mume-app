/** @file mobileTerminalDeck.test.ts — Verifies tile classification, 8-way bindings, and Skills/Spells grouping. */
import { describe, expect, it } from 'vitest';
import {
    MOBILE_TERMINAL_TILES, MOBILE_TERMINAL_CONTEXT_TILES, MOBILE_TERMINAL_ALL_FAMILIES, MOBILE_TERMINAL_LOOT_ALL, MOBILE_TERMINAL_TAKE_ALL, MOBILE_TERMINAL_RENT_COMMANDS, MOBILE_TERMINAL_GET_FROM_BUTTON,
    createMobileTerminalTileButton,
    getTerminalVerbGroups,
    terminalTileContainsCommand,
} from './mobileTerminalDeck';
import { buildSuggestedTerminalTiles, formatSuggestedCmdSubtitle, isTerminalLootTarget } from './mobileTerminalSuggested';
import { createButton } from './buttonFactory';
import type { MobileTerminalTile } from '../hooks/useMobileTerminalDeck';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

const btn = (command: string, label = command, setId = 'abilities') =>
    createButton({ id: `test-${command}`, label, command, setId });

describe('mobileTerminalDeck', () => {
    it('defines the ordered retro terminal tiles', () => {
        expect(MOBILE_TERMINAL_TILES.map(t => t.id)).toEqual([
            'fight', 'protect', 'skills', 'spells',
            'equipped', 'inventory', 'room',
            'doors', 'food', 'use', 'mount',
            'group', 'chat', 'info',
        ]);
    });

    it('routes wear/drop/get/camp/drag/open/eat/cast to their intended buckets', () => {
        const tile = (id: string) => MOBILE_TERMINAL_TILES.find(t => t.id === id)!;
        expect(terminalTileContainsCommand(tile('equipped'), btn('remove %n'), 'Move')).toBe(true);
        expect(terminalTileContainsCommand(tile('equipped'), btn('wear %n'), 'Move')).toBe(false);
        expect(terminalTileContainsCommand(tile('equipped'), btn('wield %n'), 'Move')).toBe(false);
        expect(terminalTileContainsCommand(tile('equipped'), btn('look %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('equipped'), btn('consider %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('equipped'), btn('examine %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('wear %n'), 'Move')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('wield %n'), 'Move')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('look %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('consider %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('examine %n'), 'Observation')).toBe(true);
        expect(terminalTileContainsCommand(tile('inventory'), btn('drop %n'), 'Move')).toBe(true);
        expect(terminalTileContainsCommand(tile('room'), btn('get %n'), 'Move')).toBe(true);
        expect(terminalTileContainsCommand(tile('room'), btn('camp'), 'Modify')).toBe(true);
        expect(terminalTileContainsCommand(tile('room'), btn('drag %n'), 'Modify')).toBe(true);
        expect(terminalTileContainsCommand(tile('room'), btn('butcher %n'), 'Corpses')).toBe(true);
        expect(terminalTileContainsCommand(tile('doors'), btn('open %n'), 'Modify')).toBe(true);
        expect(terminalTileContainsCommand(tile('food'), btn('eat %n'), 'Use')).toBe(true);
        expect(terminalTileContainsCommand(tile('spells'), btn("cast 'fireball' %n"), 'Mage')).toBe(true);
        expect(terminalTileContainsCommand(tile('skills'), btn('bash %n'), 'Warrior')).toBe(true);
        expect(terminalTileContainsCommand(tile('chat'), btn('say'), 'Communication')).toBe(true);
        expect(terminalTileContainsCommand(tile('group'), btn('rescue %n'), 'Warrior')).toBe(true);
    });

    it('limits contextual loot and take families to their gameplay actions', () => {
        const loot = MOBILE_TERMINAL_CONTEXT_TILES.find(t => t.id === 'loot')!;
        const take = MOBILE_TERMINAL_CONTEXT_TILES.find(t => t.id === 'take')!;
        for (const command of ['watch', 'camp', 'search', 'scan', 'look', 'open %n']) {
            expect(terminalTileContainsCommand(loot, btn(command))).toBe(false);
            expect(terminalTileContainsCommand(take, btn(command))).toBe(false);
        }
        expect(terminalTileContainsCommand(loot, btn('butcher %n'))).toBe(true);
        expect(terminalTileContainsCommand(loot, btn('drag %n'))).toBe(true);
        expect(terminalTileContainsCommand(take, btn('drag %n'))).toBe(false);
        expect(terminalTileContainsCommand(take, btn('butcher %n'))).toBe(false);
        expect(terminalTileContainsCommand(take, btn('get %n'))).toBe(true);
        expect(terminalTileContainsCommand(loot, btn('get %n'))).toBe(false);
        expect(createMobileTerminalTileButton(loot, [MOBILE_TERMINAL_LOOT_ALL]).id).toBe('mobile-terminal-loot');
        expect(createMobileTerminalTileButton(take, [btn('get %n')]).id).toBe('mobile-terminal-take');
    });

    it('assigns preferred center and 8-way swipe bindings', () => {
        const roomTile = MOBILE_TERMINAL_TILES.find(t => t.id === 'room')!;
        const commands = [btn('look %n', 'Look'), btn('get %n', 'Get'), btn('butcher %n', 'Butcher'), btn('camp', 'Camp'), btn('drag %n', 'Drag'), btn('scan', 'Scan')];
        const tileBtn = createMobileTerminalTileButton(roomTile, commands);
        expect(tileBtn.command).toBe('look %n');
        expect(tileBtn.swipeCommands?.right).toBe('get %n');
        expect(tileBtn.swipeCommands?.down).toBe('camp');
        expect(tileBtn.swipeCommands?.left).toBe('drag %n');
        expect(tileBtn.swipeCommands?.nw).toBe('scan');
        expect(tileBtn.swipeCommands?.se).toBe('butcher %n');
    });

    it('includes creation spells in the Heal group', () => {
        const spells = [
            btn("cast 'fireball' %n", 'Fireball'),
            btn("cast 'cure light' %n", 'Cure Light'),
            btn("cast 'armour' %n", 'Armour'),
            btn("cast 'create light'", 'Create Light'),
            btn("cast 'create food'", 'Create Food'),
            btn("cast 'create water'", 'Create Water'),
        ];
        const groups = getTerminalVerbGroups('spells', spells);
        expect(groups.map(g => g.id)).toEqual(['damage', 'heal', 'buffs']);
        expect(groups.find(g => g.id === 'heal')?.commands.map(c => c.label)).toEqual(['Cure Light', 'Create Light', 'Create Food', 'Create Water']);
    });

    it('builds auto-pointed Suggested tiles out of combat and switches to combat tiles in combat', () => {
        const makeTile = (id: MobileTerminalTile['id'], commands: ReturnType<typeof btn>[]): MobileTerminalTile => {
            const def = MOBILE_TERMINAL_ALL_FAMILIES.find(t => t.id === id)!;
            return { ...def, commands, button: createMobileTerminalTileButton(def, commands) };
        };
        const tiles: MobileTerminalTile[] = [
            makeTile('fight', [btn('kill %n', 'Hit'), btn('consider %n', 'Consider')]),
            makeTile('skills', [btn('bash %n', 'Bash'), btn('kick %n', 'Kick')]),
            makeTile('spells', [btn("cast 'fireball' %n", 'Fireball')]),
            makeTile('room', [btn('look %n', 'Look'), btn('get %n', 'Get')]),
            makeTile('rent', MOBILE_TERMINAL_RENT_COMMANDS),
            makeTile('loot', [MOBILE_TERMINAL_LOOT_ALL, MOBILE_TERMINAL_GET_FROM_BUTTON, btn('butcher %n')]),
            makeTile('take', [btn('get %n', 'Get'), MOBILE_TERMINAL_TAKE_ALL]),
            makeTile('doors', [btn('open %n', 'Open'), btn('close %n', 'Close')]),
            makeTile('mount', [btn('ride %n', 'Ride'), btn('dismount', 'Dismount')]),
            makeTile('inventory', [btn('wear %n', 'Wear')]),
            makeTile('food', [btn('eat %n', 'Eat'), btn('drink %n', 'Drink')]),
            makeTile('group', [btn('assist %n', 'Assist'), btn('follow %n', 'Follow'), btn('rescue %n', 'Rescue')]),
            makeTile('info', [btn('score', 'Score')]),
        ];
        // --- Room opportunities and invitations ---
        const empty = buildSuggestedTerminalTiles({ tiles, entries: [], inCombat: false, atShop: false, atPractice: false, groupCount: 0 });
        expect(empty.map(t => t.suggestedLabel)).toEqual(['Mount']);
        const afterDeath = buildSuggestedTerminalTiles({ tiles, entries: [], inCombat: false, atShop: false, atPractice: false, groupCount: 0, recentDeathInRoom: true });
        expect(afterDeath.map(t => t.suggestedLabel)).toEqual(['Mount', 'Loot']);
        expect(afterDeath[1].suggestedCommand.command).toBe('examine corpse');
        expect(formatSuggestedCmdSubtitle(afterDeath[1].suggestedCommand, afterDeath[1].suggestedTarget)).toBe('examine corpse');
        const fixtureOnly = buildSuggestedTerminalTiles({
            tiles,
            entries: [{ id: 'obj-sign', label: 'a sign about rules', context: 'sign', keyword: 'sign', category: 'cat-room-object', group: 'objects', scope: 'room' }],
            inCombat: false, atShop: false, atPractice: false, groupCount: 0,
        });
        expect(fixtureOnly.map(t => t.suggestedLabel)).toEqual(['Mount']);
        const multiObjects = buildSuggestedTerminalTiles({
            tiles,
            entries: [
                { id: 'obj-boots', label: 'a pair of rigid leather boots', context: 'boots', keyword: 'boots', category: 'cat-room-object', group: 'objects', scope: 'room' },
                { id: 'obj-sword', label: 'a broadsword', context: 'sword', keyword: 'sword', category: 'cat-room-object', group: 'objects', scope: 'room' },
            ],
            inCombat: false, atShop: false, atPractice: false, groupCount: 0,
        });
        expect(multiObjects.find(t => t.suggestedKey === 'sug-take')?.suggestedCommand.command).toBe('get all');
        const inn = buildSuggestedTerminalTiles({ tiles, entries: [], inCombat: false, atShop: false, atPractice: false, atInn: true, groupCount: 0 });
        expect(inn[0].suggestedLabel).toBe('Log off');
        expect(inn[0].suggestedCommand.command).toBe('rent');
        expect(inn[0].button.swipeCommands?.up).toBe('offer');
        const allyEntries: CommandActionTargetEntry[] = [
            { id: 'player-legolas', label: 'Legolas', context: 'legolas', keyword: 'legolas', category: 'cat-ally', group: 'players', scope: 'room' },
        ];
        const withAlly = buildSuggestedTerminalTiles({ tiles, entries: allyEntries, followInvitation: 'Legolas',
            inCombat: false, atShop: false, atPractice: false, groupCount: 0 });
        expect(withAlly[0].suggestedLabel).toBe('Follow');
        expect(formatSuggestedCmdSubtitle(withAlly[0].suggestedCommand, withAlly[0].suggestedTarget)).toBe('follow legolas');

        const stableEntries: CommandActionTargetEntry[] = [
            { id: 'npc-horse', label: 'a chestnut horse', context: 'horse', keyword: 'horse', category: 'cat-mount', group: 'npcs', scope: 'room' },
            { id: 'obj-sign', label: 'a sign about rules', context: 'sign', keyword: 'sign', category: 'cat-room-object', group: 'objects', scope: 'room' },
            { id: 'obj-boots', label: 'a pair of rigid leather boots', context: 'boots', keyword: 'boots', category: 'cat-room-object', group: 'objects', scope: 'room' },
        ];
        const stable = buildSuggestedTerminalTiles({ tiles, entries: stableEntries, isHungry: true,
            inCombat: false, atShop: false, atPractice: false, groupCount: 0 });
        expect(stable.map(t => t.suggestedLabel)).toEqual(['Control', 'Food', 'Mount', 'Attack', 'Loot']);
        expect(stable[1].suggestedCommand.command).toBe('eat %n');
        expect(stable[2].suggestedCommand.command).toBe('ride %n');
        expect(stable[3].suggestedTarget?.keyword).toBe('horse');
        expect(stable[4].suggestedCommand.command).toBe('get %n');
        expect(formatSuggestedCmdSubtitle(stable[4].suggestedCommand, stable[4].suggestedTarget)).toBe('get boots');
        expect(stableEntries.filter(e => isTerminalLootTarget(e, 'take')).map(e => e.id)).toEqual(['obj-sign', 'obj-boots']);

        const entries: CommandActionTargetEntry[] = [
            { id: 'npc-orc', label: 'a snarling orc', context: 'orc', keyword: 'orc', category: 'cat-npc', group: 'npcs', scope: 'room' },
            { id: 'obj-corpse', label: 'the corpse of a goblin', context: 'corpse', keyword: 'corpse', category: 'cat-corpse', group: 'objects', scope: 'room' },
            { id: 'exit-down', label: 'down', context: 'down', keyword: 'down', category: 'cat-exit', group: 'objects', scope: 'room', hasDoor: true, isClosed: true },
        ];

        const explore = buildSuggestedTerminalTiles({ tiles, entries, inCombat: false, atShop: false, atPractice: false, groupCount: 0 });
        expect(explore.map(t => t.suggestedLabel)).toEqual(['Control', 'Door', 'Corpse', 'Mount', 'Attack', 'Loot']);
        expect(explore[1].suggestedTarget?.context).toBe('down');
        expect(explore[2].suggestedTarget?.keyword).toBe('corpse');
        expect(explore[5].suggestedCommand.command).toBe('examine corpse');

        expect(entries.filter(e => isTerminalLootTarget(e, 'take')).map(e => e.id)).toEqual(['obj-corpse']);

        // --- Combat and explicit target precedence ---
        const combat = buildSuggestedTerminalTiles({ tiles, entries, inCombat: true, currentTarget: 'orc', atShop: false, atPractice: false, groupCount: 2 });
        expect(combat.map(t => t.suggestedLabel)).toEqual(['Control', 'Damage', 'Attack', 'Door', 'Corpse', 'Mount', 'Loot']);
        expect(combat.find(t => t.suggestedKey === 'sug-take')?.suggestedCommand.command).toBe('examine corpse');
        const offensiveTargets = (items: typeof combat) => items
            .filter(t => ['sug-damage', 'sug-fight'].includes(t.suggestedKey))
            .map(t => t.suggestedTarget?.context);
        expect(offensiveTargets(combat)).toEqual(['orc', 'orc']);
        const selectedPlayer = buildSuggestedTerminalTiles({ tiles, entries: [...entries, ...allyEntries], inCombat: true, currentTarget: 'legolas', atShop: false, atPractice: false, groupCount: 0 });
        expect(offensiveTargets(selectedPlayer)).toEqual(['legolas', 'legolas']);
        const numberedTarget = buildSuggestedTerminalTiles({ tiles, entries, inCombat: false, currentTarget: '2.orc', atShop: false, atPractice: false, groupCount: 0 });
        expect(offensiveTargets(numberedTarget)).toEqual(['2.orc']);
    });
});
