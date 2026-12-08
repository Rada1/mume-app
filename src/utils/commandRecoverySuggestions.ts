/**
 * @file commandRecoverySuggestions.ts
 * @description Suggests canonical MUME commands for a few common natural phrasings.
 */

// --- Types Section ---
import type { CommandAlias, GmcpOccupant } from '../types';
import type { CommandTargetSuggestion } from '../objects/targetSuggestionTypes';
import { getRoomInspectionTargetSuggestions, getRoomTargetSuggestions } from './commandSuggestionUtils';
import { MUME_COMMANDS } from './mumeCommandCatalog';

export interface CommandRecoverySuggestion {
    key: string;
    label: string;
    command: string;
    hint: string;
}

interface NaturalActionPattern {
    pattern: RegExp;
    command: 'get' | 'examine';
    targets: 'objects' | 'room';
    hint: string;
}

// --- Phrase Matching ---
const NATURAL_ACTION_PATTERNS: NaturalActionPattern[] = [
    { pattern: /^(?:pick\s+up|grab|lift(?:\s+up)?)\s+(.+)$/i, command: 'get', targets: 'objects', hint: 'Pick up' },
    { pattern: /^(?:flip|turn\s+(?:over\s+)?)(.+?)(?:\s+(?:over|upside\s+down))?$/i, command: 'examine', targets: 'room', hint: 'Closest available action' },
    { pattern: /^(?:look\s+at|inspect)\s+(.+)$/i, command: 'examine', targets: 'room', hint: 'Inspect' }
];

const normalizeWords = (value: string): string[] => value.toLowerCase()
    .replace(/\b(?:the|a|an|that|this|some)\b/g, ' ')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const targetsMatchingPhrase = (
    phrase: string,
    suggestions: CommandTargetSuggestion[]
): CommandTargetSuggestion[] => {
    const queryWords = normalizeWords(phrase).filter(word => !/^\d+\.$/.test(word));
    if (!queryWords.length) return [];

    return suggestions.filter(suggestion => {
        const targetWords = new Set(normalizeWords(`${suggestion.label} ${suggestion.value}`)
            .map(word => word.replace(/^\d+\./, '')));
        return queryWords.every(word => targetWords.has(word));
    }).slice(0, 3);
};

const toActionSuggestions = (
    command: NaturalActionPattern['command'],
    targets: CommandTargetSuggestion[],
    hint: string
): CommandRecoverySuggestion[] => targets.map(target => ({
    key: `${command}-${target.key}`,
    label: `${command.charAt(0).toUpperCase()}${command.slice(1)} ${target.label}`,
    command: `${command} ${target.value}`,
    hint
}));

const naturalPhraseSuggestions = (
    input: string,
    roomObjects: GmcpOccupant[],
    roomCharacters: GmcpOccupant[],
    getObjectTargets: (objects: GmcpOccupant[]) => CommandTargetSuggestion[],
    getRoomTargets: (characters: GmcpOccupant[], objects: GmcpOccupant[]) => CommandTargetSuggestion[]
): CommandRecoverySuggestion[] => {
    const text = input.trim().replace(/^(?:(?:i\s+want\s+to|i(?:'d|\s+would)\s+like\s+to|can\s+you|please)\s+)/i, '');
    for (const action of NATURAL_ACTION_PATTERNS) {
        const match = action.pattern.exec(text);
        if (!match) continue;
        const objectTargets = getObjectTargets(roomObjects);
        const availableTargets = action.targets === 'objects'
            ? objectTargets
            : getRoomTargets(roomCharacters, roomObjects);
        const matchingTargets = targetsMatchingPhrase(match[1], availableTargets);
        const suggestions = [
            ...toActionSuggestions(action.command, matchingTargets, action.hint),
            ...(action.command === 'get'
                ? toActionSuggestions('examine', matchingTargets, 'Inspect instead')
                : [])
        ]
            .filter(suggestion => suggestion.command.toLowerCase() !== text.toLowerCase());
        if (suggestions.length) return suggestions.slice(0, 4);
    }
    return [];
};

// --- Fuzzy Command Matching ---
const editDistance = (left: string, right: string): number => {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
        let diagonal = previous[0];
        previous[0] = leftIndex;
        for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
            const above = previous[rightIndex];
            previous[rightIndex] = Math.min(
                previous[rightIndex] + 1,
                previous[rightIndex - 1] + 1,
                diagonal + Number(left[leftIndex - 1] !== right[rightIndex - 1])
            );
            diagonal = above;
        }
    }
    return previous[right.length];
};

const typoSuggestions = (
    input: string,
    aliases: CommandAlias[]
): CommandRecoverySuggestion[] => {
    const match = /^(\s*)(\S+)([\s\S]*)$/.exec(input);
    const token = match?.[2].toLowerCase();
    if (!match || !token || token.length < 4 || token.startsWith('/') || token.startsWith('!')) return [];

    const maxDistance = token.length >= 7 ? 2 : 1;
    const commandNames = new Set([
        ...MUME_COMMAND_NAMES,
        ...aliases.map(alias => alias.name.toLowerCase())
    ]);
    return [...commandNames]
        .map(name => ({ name, distance: editDistance(token, name) }))
        .filter(candidate => candidate.name !== token && candidate.distance <= maxDistance)
        .sort((left, right) => left.distance - right.distance || left.name.localeCompare(right.name))
        .slice(0, 3)
        .map(candidate => {
            const command = `${match[1]}${candidate.name}${match[3]}`.trim();
            return {
                key: `typo-${candidate.name}`,
                label: command,
                command,
                hint: 'Similar command'
            };
        });
};

const MUME_COMMAND_NAMES = MUME_COMMANDS.map(entry => entry.full);

// --- Public API ---
export const getCommandRecoverySuggestions = (
    input: string,
    roomObjects: GmcpOccupant[],
    roomCharacters: GmcpOccupant[],
    aliases: CommandAlias[],
    canTryTypoMatch: boolean
): CommandRecoverySuggestion[] => {
    const naturalSuggestions = naturalPhraseSuggestions(
        input,
        roomObjects,
        roomCharacters,
        objects => getRoomTargetSuggestions([], objects, 'objects'),
        (characters, objects) => getRoomInspectionTargetSuggestions(characters, objects)
    );
    if (naturalSuggestions.length) return naturalSuggestions;
    const typoMatches = canTryTypoMatch ? typoSuggestions(input, aliases) : [];
    if (typoMatches.length) return typoMatches;
    return [
        { key: 'common-look', label: 'Look around', command: 'look', hint: 'See this room' },
        { key: 'common-inventory', label: 'Check inventory', command: 'inventory', hint: 'See your items' },
        { key: 'common-help', label: 'Help', command: 'help', hint: 'Browse command help' }
    ];
};
