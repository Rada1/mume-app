/** @file tutorialHintCommands.ts — Resolves actionable commands in tutorial hint blocks. */
import { getMovementDirectionLabel, normalizeMovementDirection } from './movementDirections';
import { splitLogHintInstruction } from './logHintLines';
import { getCommandTreeBasePreview, getCommandTreeTargetPreview } from './commandTreePreview';

// --- Supported Tutorial Commands ---

const STANDALONE = /^(?:look|inventory|equipment|exits|flee|camp|rest|score|stand|dismount|say yes)$/;
const TARGETED = /^(?:look|open|wield|get|hold|wear|follow|consider|help|ride) [\w.'-]+(?: [\w.'-]+){0,4}$/;
const DIRECTIONS = 'north|south|east|west|up|down|northeast|northwest|southeast|southwest';
const DIRECTION_LIST = new RegExp(`^(?:${DIRECTIONS})(?:,\\s+(?:or\\s+)?(?:${DIRECTIONS}))+$`);
const DIRECTED_HINT = new RegExp(`\\b(?:head|go|move)\\s+(${DIRECTIONS})\\b`, 'i');

export const getHintDirection = (line: string): string | undefined => line.match(DIRECTED_HINT)?.[1].toLowerCase();

export function getTutorialHintCommand(line: string, direction?: string): string | undefined {
    const instruction = splitLogHintInstruction(line)?.[2].trim().toLowerCase();
    if (!instruction || instruction.length > 80) return undefined;
    if (typeof normalizeMovementDirection(instruction) === 'string') return getMovementDirectionLabel(instruction);
    if (direction && DIRECTION_LIST.test(instruction) && instruction.split(/\W+/).includes(direction)) return direction;
    return STANDALONE.test(instruction) || TARGETED.test(instruction) ? instruction : undefined;
}

const ALIASES: Record<string, string> = {
    l: 'look', lo: 'look', i: 'inventory', in: 'inventory', inv: 'inventory',
    eq: 'equipment', equ: 'equipment', ex: 'exits', exi: 'exits',
    con: 'consider', sc: 'score', yes: 'say yes'
};

export function matchesTutorialCommand(sent: string | undefined, expected: string | null): boolean {
    if (!sent || !expected) return false;
    const normalized = sent.trim().toLowerCase().replace(/\s+/g, ' ');
    if (typeof normalizeMovementDirection(normalized) === 'string') return getMovementDirectionLabel(normalized) === expected;
    const [verb, ...args] = normalized.split(' ');
    const rest = args.join(' ').replace(/^1\./, '');
    if (expected === 'dismount' && verb === 'dismount') return true;
    if (expected === 'open exit' && /^exit [nsewud]+$/.test(rest) && verb === 'open') return true;
    return [ALIASES[verb] ?? verb, rest].filter(Boolean).join(' ') === expected;
}

// --- Existing Command Menu Route ---

const COMMAND_FAMILIES: Record<string, string> = {
    look: 'observe', consider: 'observe', get: 'gear', wield: 'gear', hold: 'gear', wear: 'gear',
    open: 'interact', camp: 'interact', ride: 'mounts', dismount: 'mounts',
    exits: 'information', score: 'information', help: 'information', inventory: 'information', equipment: 'information'
};

export const getTutorialCommandFamily = (command: string | null): string | undefined =>
    command ? COMMAND_FAMILIES[command.split(' ')[0]] : undefined;

export function isTutorialCommandChoice(template: string, expected: string | null): boolean {
    if (!expected) return false;
    const base = getCommandTreeBasePreview(template).toLowerCase();
    if (matchesTutorialCommand(base, expected)) return true;
    return base === expected.split(' ')[0] || (base === 'open exit' && expected.startsWith('open '));
}

export function isTutorialTarget(
    template: string, expected: string | null, context?: string, keyword?: string, label?: string
): boolean {
    if (!expected || !isTutorialCommandChoice(template, expected)) return false;
    if (expected === 'dismount') return Boolean(context);
    if (!expected.includes(' ')) return false;
    if (context && /^([2-9]|\d{2,})\./.test(context)) return false;
    if (matchesTutorialCommand(getCommandTreeTargetPreview(template, context), expected)) return true;
    const [verb, ...words] = expected.split(' ');
    const noun = words.join(' ');
    if ([context, keyword].some(value => value && matchesTutorialCommand(`${verb} ${value}`, expected))) return true;
    return Boolean(label && noun && label.toLowerCase().split(/[^\w'-]+/).includes(noun));
}
