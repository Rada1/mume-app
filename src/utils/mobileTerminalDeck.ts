/** @file mobileTerminalDeck.ts — 12-tile mobile retro terminal deck definitions, classification, and verb grouping. */
import type { CustomButton, SwipeDirection } from '../types';
import { createButton } from './buttonFactory';
import { getCommandTreeSection } from './commandTreeSections';
import { isCommandTreePracticeAction } from './commandTreePractice';
import { isCommandTreeSocial, MOBILE_SOCIAL_SHORTCUTS } from './commandTreeSocial';
import { getSkillPresentation } from './skillPresentation';
import { getSkillSwipeAbbreviation } from './skillSwipeAbbreviations';

// --- Types & Constants ---
export type TerminalTileId =
    | 'fight' | 'skills' | 'spells' | 'loot' | 'take' | 'rent'
    | 'equipped' | 'inventory' | 'room'
    | 'doors' | 'food' | 'mount' | 'use' | 'protect'
    | 'group' | 'chat' | 'info';

export interface TerminalTileSpec {
    id: TerminalTileId;
    label: string;
    accent: string;
    itemsHeader: string;
    groups: number[];
    preferred: string;
    preferredSwipes?: Partial<Record<SwipeDirection, string>>;
}

export interface TerminalVerbGroup {
    id: string;
    label: string;
    commands: CustomButton[];
}

export const MOBILE_TERMINAL_DIRECTIONS: SwipeDirection[] = ['up', 'right', 'down', 'left', 'nw', 'ne', 'sw', 'se'];

export const TERMINAL_DIR_ARROWS: Record<SwipeDirection, string> = {
    nw: '↖', up: '↑', ne: '↗',
    right: '→', se: '↘', down: '↓',
    sw: '↙', left: '←',
};

export const MOBILE_TERMINAL_TILES: TerminalTileSpec[] = [
    {
        id: 'fight', label: 'Attack', accent: '#f87171', itemsHeader: 'Targets',
        groups: [0, 2], preferred: 'hit',
        preferredSwipes: { down: 'disengage', left: 'consider', up: 'assist' },
    },
    {
        id: 'protect', label: 'Protect', accent: '#4ade80', itemsHeader: 'Allies',
        groups: [0], preferred: 'protect', preferredSwipes: { up: 'rescue' },
    },
    {
        id: 'skills', label: 'Skills', accent: '#f87171', itemsHeader: 'Targets',
        groups: [0, 3], preferred: 'bash',
        preferredSwipes: { up: 'bash', right: 'kick', down: 'sneak', left: 'shoot', nw: 'track', ne: 'backstab', sw: 'hide', se: 'reveal' },
    },
    {
        id: 'spells', label: 'Spells', accent: '#c084fc', itemsHeader: 'Targets',
        groups: [0], preferred: "cast 'magic missile'",
        preferredSwipes: { up: "cast 'cure light'", right: "cast 'burning hands'", down: "cast 'armour'", left: "cast 'create light'" },
    },
    {
        id: 'equipped', label: 'Equipped', accent: '#eab308', itemsHeader: 'Worn Gear',
        groups: [2, 3], preferred: 'remove',
        preferredSwipes: { up: 'examine', right: 'look', down: 'draw', left: 'sheath', nw: 'consider', ne: 'repair', sw: 'get from' },
    },
    {
        id: 'inventory', label: 'Inventory', accent: '#eab308', itemsHeader: 'In Your Bags',
        groups: [2, 3], preferred: 'drop',
        preferredSwipes: { up: 'wear', right: 'wield', down: 'put', left: 'give', nw: 'hold', ne: 'examine', sw: 'look', se: 'consider' },
    },
    {
        id: 'room', label: 'Room', accent: '#f8fafc', itemsHeader: 'Room & Ground',
        groups: [2, 3], preferred: 'look',
        preferredSwipes: { up: 'examine', right: 'get', down: 'camp', left: 'drag', nw: 'scan', ne: 'search', sw: 'get from', se: 'butcher' },
    },
    {
        id: 'doors', label: 'Control doors', accent: '#f97316', itemsHeader: 'Exits & Doors',
        groups: [0, 1, 3], preferred: 'open',
        preferredSwipes: { up: 'close', right: 'unlock', down: 'lock', left: 'pick', nw: 'knock' },
    },
    {
        id: 'food', label: 'Food', accent: '#38bdf8', itemsHeader: 'Provisions',
        groups: [3], preferred: 'eat',
        preferredSwipes: { up: 'drink', right: 'fill', down: 'quaff', left: 'pour' },
    },
    {
        id: 'use', label: 'Use', accent: '#c18b5b', itemsHeader: 'Items',
        groups: [3], preferred: 'draw',
        preferredSwipes: { up: 'wield', right: 'use', down: 'quaff', left: 'mix', nw: 'smoke' },
    },
    {
        id: 'mount', label: 'Mount', accent: '#44ff70', itemsHeader: 'Mounts',
        groups: [1, 3], preferred: 'ride',
        preferredSwipes: { up: 'dismount', right: 'lead', down: 'saddle', left: 'unsaddle' },
    },
    {
        id: 'group', label: 'Group', accent: '#44ff70', itemsHeader: 'Group Roster',
        groups: [0, 4], preferred: 'assist',
        preferredSwipes: { up: 'rescue', right: 'follow', down: 'group', left: 'tell group' },
    },
    {
        id: 'chat', label: 'Chat', accent: '#38bdf8', itemsHeader: 'Recipients',
        groups: [4], preferred: 'say',
        preferredSwipes: { up: 'tell', right: 'group', down: 'narrate', left: 'whisper', nw: 'ask', ne: 'yell', sw: 'smile', se: 'nod' },
    },
    {
        id: 'info', label: 'Info', accent: '#f8fafc', itemsHeader: 'Reports',
        groups: [2], preferred: 'score',
        preferredSwipes: { up: 'stat', right: 'who', down: 'affect', left: 'where' },
    },
];

export const MOBILE_TERMINAL_CONTEXT_TILES: TerminalTileSpec[] = [
    { id: 'rent', label: 'Log off', accent: '#eab308', itemsHeader: 'Inn', groups: [], preferred: 'rent', preferredSwipes: { up: 'offer' } },
    { id: 'loot', label: 'Scavenge', accent: '#eab308', itemsHeader: 'Corpses',
        groups: [2, 3], preferred: 'butcher',
        preferredSwipes: { up: 'examine', right: 'forage', down: 'butcher', left: 'scalp', nw: 'drain', ne: 'drag' } },
    { id: 'take', label: 'Take', accent: '#eab308', itemsHeader: 'Ground Items',
        groups: [2, 3], preferred: 'get %n',
        preferredSwipes: { up: 'examine', right: 'get all', left: 'consider' } },
];

export const MOBILE_TERMINAL_ALL_FAMILIES = [...MOBILE_TERMINAL_TILES, ...MOBILE_TERMINAL_CONTEXT_TILES];

export const MOBILE_TERMINAL_RENT_COMMANDS = [
    createButton({ id: 'mobile-terminal-rent', label: 'Rent', command: 'rent', setId: 'Inn' }),
    createButton({ id: 'mobile-terminal-offer', label: 'Offer', command: 'offer', setId: 'Inn' }),
];

export const MOBILE_TERMINAL_LOOT_ALL = createButton({
    id: 'mobile-terminal-loot-all', label: 'Loot all', command: 'get all %n', setId: 'Move', color: '#eab308',
});
export const MOBILE_TERMINAL_TAKE_ALL = createButton({
    id: 'mobile-terminal-take-all', label: 'Get all', command: 'get all', setId: 'Move', color: '#eab308',
});

// --- Command Classification ---
const FIGHT_VERBS = new Set(['hit', 'kill', 'con', 'assist']);
const EQUIP_VERBS = new Set(['remove', 'draw', 'sheath', 'sheathe', 'look', 'consider', 'examine', 'open', 'close', 'smoke', 'use', 'light', 'snuff']);
const INVENTORY_VERBS = new Set(['wear', 'wield', 'hold', 'drop', 'put', 'give', 'light', 'snuff', 'recite', 'use', 'crush', 'mix', 'smoke', 'read', 'quaff', 'fill', 'empty', 'pour', 'look', 'consider', 'examine', 'open', 'close']);
const ROOM_VERBS = new Set(['get', 'take', 'butcher', 'scalp', 'drain', 'drag', 'camp', 'look', 'examine', 'consider', 'scan', 'search', 'scout', 'buy', 'sell', 'list', 'open', 'close']);
const DOOR_VERBS = new Set(['open', 'close', 'lock', 'unlock', 'pick', 'knock', 'bash']);
const FOOD_VERBS = new Set(['eat', 'drink', 'taste', 'sip', 'quaff', 'pour', 'fill']);
const MOUNT_VERBS = new Set(['ride', 'dismount', 'lead', 'saddle', 'unsaddle']);
const GROUP_VERBS = new Set(['assist', 'rescue', 'follow', 'group', 'gtell']);
const CHAT_VERBS = new Set(['say', 'tell', 'whisper', 'ask', 'narrate', 'yell', 'shout', 'sing', 'pray']);

const getCommandVerb = (command: string): string => command.trim().split(/\s+/)[0]?.toLowerCase() || '';

export const terminalTileContainsCommand = (
    tile: TerminalTileSpec,
    button: CustomButton,
    section = getCommandTreeSection(button),
): boolean => {
    const trimmed = button.command.trim();
    const verb = getCommandVerb(trimmed);
    if (!verb || /^flee(?:\s|$)/i.test(trimmed)) return false;
    if (isCommandTreePracticeAction(button)) return tile.id === 'info';

    switch (tile.id) {
        case 'rent':
            return /^(?:rent|offer)$/i.test(trimmed);
        case 'loot':
            return ['butcher', 'scalp', 'drain', 'drag', 'forage'].includes(verb)
                || /^(?:examine|look)\s+%n$/i.test(trimmed);
        case 'take':
            return /^(?:get|take|examine|look|consider)\s+%n$/i.test(trimmed);
        case 'fight':
            return FIGHT_VERBS.has(verb);
        case 'protect':
            return verb === 'protect' || verb === 'rescue';
        case 'spells':
            return section === 'Mage' || section === 'Cleric' || verb === 'cast';
        case 'skills':
            if (verb === 'cast' || section === 'Mage' || section === 'Cleric') return false;
            if (FIGHT_VERBS.has(verb) || verb === 'pick') return false;
            return ['Combat action', 'Warrior', 'Thief', 'Ranger'].includes(section);
        case 'chat':
            return (button.setId === 'trait-communication' || CHAT_VERBS.has(verb)) && !isCommandTreeSocial(button) && section !== 'Social actions';
        case 'equipped':
            return EQUIP_VERBS.has(verb);
        case 'inventory':
            return INVENTORY_VERBS.has(verb) || section === 'Use';
        case 'room':
            if (section === 'Observation') return true;
            return ROOM_VERBS.has(verb);
        case 'doors':
            return DOOR_VERBS.has(verb) || /^(?:cast|commune)\s+['"](?:block door|break door)['"]/i.test(trimmed);
        case 'food':
            return FOOD_VERBS.has(verb);
        case 'use':
            return ['draw', 'wield', 'use', 'quaff', 'mix', 'smoke'].includes(verb);
        case 'mount':
            return section === 'Mounts' || section === 'Mount equipment' || MOUNT_VERBS.has(verb);
        case 'group':
            return GROUP_VERBS.has(verb) || /^tell\s+group\b/i.test(trimmed);
        case 'info':
            return ['Character', 'Game', 'Navigation', 'People', 'Weather'].includes(section);
        default:
            return false;
    }
};

export const getTerminalCommandShortLabel = (button: CustomButton): string => {
    const raw = (button.label || getSkillPresentation(button.command, '').label || button.command)
        .replace(/%n(?:\|[^\s]+)?/g, '')
        .replace(/^cast\s+['"]?|['"]$/gi, '')
        .trim();
    return raw || button.command;
};

export const getTerminalSwipeAbbrev = (button: CustomButton): string => {
    const short = getTerminalCommandShortLabel(button).toLowerCase();
    return getSkillSwipeAbbreviation(short);
};

// --- Initial Persistent Bindings ---
export const createMobileTerminalTileButton = (tile: TerminalTileSpec, commands: CustomButton[]): CustomButton => {
    const findMatch = (needle: string): CustomButton | undefined => {
        const lower = needle.toLowerCase();
        return commands.find(cmd => {
            const c = cmd.command.trim().toLowerCase();
            return c === lower || c.startsWith(`${lower} `) || c.startsWith(`cast '${lower}'`);
        });
    };

    const center = findMatch(tile.preferred) || commands[0];
    const used = new Set<string>(center ? [center.command] : []);
    const swipeCommands: Partial<Record<SwipeDirection, string>> = {};
    const swipeActionTypes: Partial<Record<SwipeDirection, CustomButton['actionType']>> = {};

    if (tile.preferredSwipes) {
        for (const dir of MOBILE_TERMINAL_DIRECTIONS) {
            const pref = tile.preferredSwipes[dir];
            if (!pref) continue;
            const match = findMatch(pref);
            if (match && !used.has(match.command)) {
                used.add(match.command);
                swipeCommands[dir] = match.command;
                swipeActionTypes[dir] = match.actionType || 'command';
            }
        }
    }

    for (const dir of MOBILE_TERMINAL_DIRECTIONS) {
        if (swipeCommands[dir]) continue;
        const next = commands.find(cmd => !used.has(cmd.command));
        if (!next) break;
        used.add(next.command);
        swipeCommands[dir] = next.command;
        swipeActionTypes[dir] = next.actionType || 'command';
    }

    return {
        ...createButton({
            id: `mobile-terminal-${tile.id}`,
            label: tile.label,
            command: center?.command || '',
            setId: 'mobile-terminal-deck',
            shape: 'rect',
        }),
        style: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 },
        swipeCommands,
        swipeActionTypes,
    };
};

export { getTerminalVerbGroups } from './mobileTerminalVerbGroups';

export type TerminalClassTag = 'WAR' | 'THF' | 'RNG' | 'MAG' | 'CLR';

export const getTerminalCommandClassTag = (button: CustomButton): TerminalClassTag | null => {
    const section = getCommandTreeSection(button);
    if (section === 'Warrior') return 'WAR';
    if (section === 'Thief') return 'THF';
    if (section === 'Ranger') return 'RNG';
    if (section === 'Mage') return 'MAG';
    if (section === 'Cleric') return 'CLR';
    return null;
};

export const MOBILE_TERMINAL_GET_FROM_BUTTON: CustomButton = createButton({
    id: 'mobile-terminal-get-from',
    label: 'Get From',
    command: 'get from %n',
    setId: 'Move',
    color: '#eab308',
});

export const MOBILE_TERMINAL_MOUNT_FALLBACKS: CustomButton[] = [
    createButton({ id: 'mobile-terminal-mount-ride', label: 'Ride', command: 'ride %n', setId: 'Mounts', color: '#44ff70' }),
    createButton({ id: 'mobile-terminal-mount-dismount', label: 'Dismount', command: 'dismount', setId: 'Mounts', color: '#44ff70' }),
    createButton({ id: 'mobile-terminal-mount-lead', label: 'Lead', command: 'lead %n', setId: 'Mounts', color: '#44ff70' }),
    createButton({ id: 'mobile-terminal-mount-saddle', label: 'Saddle', command: 'saddle %n', setId: 'Mounts', color: '#44ff70' }),
    createButton({ id: 'mobile-terminal-mount-unsaddle', label: 'Unsaddle', command: 'unsaddle %n', setId: 'Mounts', color: '#44ff70' }),
];

export const getFallbackSocialCommands = (commands: CustomButton[]): CustomButton[] =>
    commands.some(isCommandTreeSocial) ? commands : MOBILE_SOCIAL_SHORTCUTS;
