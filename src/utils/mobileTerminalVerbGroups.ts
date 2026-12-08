/** @file mobileTerminalVerbGroups.ts — Sub-category clumping and top filter tabs for MobileTerminalDeckPicker. */
import type { CustomButton } from '../types';
import { getCommandTreeSection } from './commandTreeSections';
import { COMMAND_TREE_SOCIAL_THEMES } from './commandTreeSocial';
import type { TerminalTileId, TerminalVerbGroup } from './mobileTerminalDeck';

// --- Spell and skill intents ---
const ABILITY_GROUPS: Array<{ id: string; label: string; color: string; names: string[] }> = [
    { id: 'damage', label: 'Damage', color: 'var(--ansi-bright-red, #f87171)', names: ['magic missile', 'chill touch', 'burning hands', 'shocking grasp', 'earthquake', 'lightning bolt', 'colour spray', 'call lightning', 'fireball', 'magic blast', 'smother', 'poison', 'black breath', 'dispel evil', 'energy drain', 'harm', 'charge', 'backstab', 'missile', 'shoot'] },
    { id: 'control', label: 'Control', color: 'var(--ansi-bright-magenta, #c084fc)', names: ['bash', 'kick', 'command', 'charm', 'sleep', 'silence', 'dispel magic', 'blindness', 'curse', 'fear', 'hold', 'control weather', 'ventriloquate', 'block door', 'break door', 'pick', 'envenom', 'call familiar'] },
    { id: 'heal', label: 'Heal', color: 'var(--ansi-bright-green, #4ade80)', names: ['cure light', 'cure serious', 'cure critic', 'cure critical', 'cure blindness', 'cure disease', 'remove poison', 'remove curse', 'heal', 'transfer', 'raise dead', 'bandage', 'create water', 'create food', 'create light'] },
    { id: 'buffs', label: 'Buffs', color: 'var(--ansi-bright-cyan, #38bdf8)', names: ['armour', 'armor', 'shield', 'shroud', 'night vision', 'protection from evil', 'bless', 'strength', 'breath of briskness', 'sanctuary', 'store', 'enchant', 'detect magic', 'detect poison'] },
    { id: 'blink', label: 'Blink', color: 'var(--ability-travel-color, #91b3ff)', names: ['identify', 'detect invisibility', 'detect evil', 'sense life', 'locate magic', 'locate', 'locate life', 'find the path', 'scry', 'watch room', 'divination', 'teleport', 'portal', 'word of recall', 'ride', 'summon'] },
    { id: 'retreat', label: 'Retreat', color: 'var(--ansi-bright-yellow, #eab308)', names: ['escape'] },
    { id: 'stealth', label: 'Stealth', color: 'var(--ansi-bright-magenta, #c084fc)', names: ['hide', 'sneak'] },
    { id: 'more', label: 'More', color: 'var(--ansi-bright-white, #d4dce3)', names: [] },
];

const abilityName = (cmd: CustomButton): string => {
    const command = cmd.command.trim().toLowerCase();
    return (command.match(/^(?:cast|commune)\s+['"]([^'"]+)['"]/)?.[1]
        || cmd.label.replace(/%n(?:\|[^\s]+)?/g, '').trim().toLowerCase()
        || command.split(/\s+/)[0]).replace(/\s+/g, ' ');
};

export const getTerminalAbilityGroup = (cmd: CustomButton) => {
    if (/^order\s+followers(?:\s|$)/i.test(cmd.command.trim())) return ABILITY_GROUPS.find(group => group.id === 'control')!;
    if (/^recover(?:\s|$)/i.test(cmd.command.trim())) return ABILITY_GROUPS.find(group => group.id === 'damage')!;
    const name = abilityName(cmd);
    return ABILITY_GROUPS.find(group => group.names.includes(name)) || ABILITY_GROUPS[ABILITY_GROUPS.length - 1];
};

const getVerb = (cmd: CustomButton): string => cmd.command.trim().split(/\s+/)[0]?.toLowerCase() || '';

const bucketize = (
    commands: CustomButton[],
    defs: Array<{ id: string; label: string; match: (cmd: CustomButton, verb: string) => boolean }>,
): TerminalVerbGroup[] => {
    const groups = defs.map(d => ({ id: d.id, label: d.label, commands: [] as CustomButton[] }));
    for (const cmd of commands) {
        const verb = getVerb(cmd);
        const target = defs.findIndex(d => d.match(cmd, verb));
        groups[target >= 0 ? target : groups.length - 1].commands.push(cmd);
    }
    return groups.filter(g => g.commands.length > 0);
};

// --- Tile Verb Grouping ---
export const getTerminalVerbGroups = (tileId: TerminalTileId | 'social', commands: CustomButton[]): TerminalVerbGroup[] => {
    if (tileId === 'doors') {
        const belongs = (command: CustomButton, names: string[]) => {
            const raw = command.command.trim().toLowerCase();
            const spell = raw.match(/^(?:cast|commune)\s+['"]([^'"]+)['"]/)?.[1];
            return names.includes(spell || raw.split(/\s+/)[0]);
        };
        return [
            { id: 'open', label: 'Open', commands: commands.filter(command => belongs(command, ['open', 'pick', 'unlock', 'break door', 'bash', 'knock'])) },
            { id: 'close', label: 'Close', commands: commands.filter(command => belongs(command, ['close', 'lock', 'block door', 'pick'])) },
        ];
    }
    if (tileId === 'social') {
        const themeByVerb = new Map<string, string>();
        for (const theme of COMMAND_TREE_SOCIAL_THEMES) {
            for (const entry of theme.socials) themeByVerb.set(entry.command.toLowerCase(), theme.id);
        }
        return bucketize(commands, COMMAND_TREE_SOCIAL_THEMES.map(theme => ({
            id: theme.id,
            label: theme.label,
            match: (_c, v) => themeByVerb.get(v) === theme.id,
        })));
    }
    if (tileId === 'skills' || tileId === 'spells') {
        return bucketize(commands, ABILITY_GROUPS.map(group => ({
            id: group.id, label: group.label, match: cmd => getTerminalAbilityGroup(cmd).id === group.id,
        })));
    }
    if (tileId === 'chat') {
        return bucketize(commands, [
            { id: 'room', label: 'Room', match: (_c, v) => ['say', 'whisper', 'ask', 'act', 'emote'].includes(v) },
            { id: 'group', label: 'Group', match: (c, v) => ['gtell', 'gsay'].includes(v) || /^tell\s+group\b/i.test(c.command.trim()) },
            { id: 'direct', label: 'Direct', match: (_c, v) => v === 'tell' },
            { id: 'area', label: 'Area', match: (_c, v) => ['yell', 'shout', 'sing'].includes(v) },
            { id: 'global', label: 'Global', match: () => true },
        ]);
    }
    if (tileId === 'inventory') {
        return bucketize(commands, [
            { id: 'equip', label: 'Equip', match: (_c, v) => ['wear', 'wield', 'hold'].includes(v) },
            { id: 'food', label: 'Food', match: (_c, v) => ['eat', 'drink', 'taste', 'sip', 'quaff', 'fill', 'empty', 'pour'].includes(v) },
            { id: 'use', label: 'Use', match: (_c, v) => ['use', 'crush', 'mix', 'smoke', 'recite', 'read', 'light', 'snuff'].includes(v) },
            { id: 'containers', label: 'Bags', match: (c, v) => ['open', 'close'].includes(v) || /^get\s+from\b/i.test(c.command) },
            { id: 'move', label: 'Move', match: (_c, v) => ['drop', 'put', 'give'].includes(v) },
            { id: 'inspect', label: 'Inspect', match: () => true },
        ]);
    }
    if (tileId === 'equipped') {
        return bucketize(commands, [
            { id: 'gear', label: 'Remove', match: (_c, v) => ['remove', 'draw', 'sheath', 'sheathe'].includes(v) },
            { id: 'use', label: 'Use', match: (_c, v) => ['use', 'smoke', 'light', 'snuff'].includes(v) },
            { id: 'containers', label: 'Bags', match: (c, v) => ['open', 'close'].includes(v) || /^get\s+from\b/i.test(c.command) },
            { id: 'inspect', label: 'Inspect', match: () => true },
        ]);
    }
    if (tileId === 'room') {
        return bucketize(commands, [
            { id: 'take', label: 'Take', match: (_c, v) => ['get', 'take'].includes(v) },
            { id: 'corpses', label: 'Corpses', match: (_c, v) => ['butcher', 'scalp', 'drain', 'drag'].includes(v) },
            { id: 'observe', label: 'Observe', match: (c, v) => ['look', 'examine', 'consider', 'scan', 'search', 'scout'].includes(v) || getCommandTreeSection(c) === 'Observation' },
            { id: 'room', label: 'Room', match: () => true },
        ]);
    }
    if (tileId === 'info') {
        return bucketize(commands, [
            { id: 'character', label: 'Character', match: c => getCommandTreeSection(c) === 'Character' },
            { id: 'people', label: 'People', match: c => getCommandTreeSection(c) === 'People' },
            { id: 'nav', label: 'Navigation', match: c => getCommandTreeSection(c) === 'Navigation' },
            { id: 'weather', label: 'Weather', match: c => getCommandTreeSection(c) === 'Weather' },
            { id: 'game', label: 'Game', match: () => true },
        ]);
    }
    return [];
};
