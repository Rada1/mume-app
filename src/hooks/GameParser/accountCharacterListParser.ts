/**
 * @file accountCharacterListParser.ts
 * @description Parses character rows from MUME account list output.
 */

import type { CharacterEntry } from '../../types';
import { parseCharacterLoginNotice } from '../../utils/accountCharacterLoginNotice';

// --- Logic Section: Account Character Rows ---

const numberedCharacterRow = /^\s*(\d+)\)\s+([a-zA-Z]+)\s+(\d+)\s+([a-zA-Z\-]+)\s+(.*?)\s+(Yesterday|Today|[\d\w\s]+ago|Never)\s+(.*)$/i;
const characterColumns = /^([a-zA-Z\u00C0-\u00FF\-]{2,15})\s+(\S+)\s+(.+)$/;
const levelColumn = /^(?:\d{1,3}|[a-zA-Z]\d{1,3})$/;
const knownLogon = /^(\d+\s+(?:days?|yrs?|wks?|weeks?|months?|mths?|hours?|hrs?|minutes?|mins?|seconds?|secs?|years?)(?:\s+ago)?|Yesterday|Today|Never|now|new|Playing|no link|Retired|Dead)(?=\s|$)/i;
const commandNames = new Set([
    'play', 'create', 'new', 'time', 'list', 'move', 'password', 'add', 'info',
    'practice', 'link', 'lag', 'help', 'menu', 'quit', 'where'
]);

// --- Logic Section: Default Character Selection ---

export const isImmediatelyPlayableCharacter = (character: CharacterEntry): boolean => {
    const logon = character.logon.trim().toLowerCase();
    return logon === 'no link' || logon === 'playing';
};

const parseUnlinkedCharacterRow = (cleanLine: string, trimmedLine: string): CharacterEntry | null => {
    const match = trimmedLine.match(/^([a-zA-Z\u00C0-\u00FF-]{2,15})\s+.*?\bno\s+link\b\s+\S+(?:\s+.*)?$/i);
    if (!match || commandNames.has(match[1].toLowerCase())) return null;

    return {
        name: match[1],
        race: '',
        level: '',
        logon: 'no link',
        area: '',
        rent: '',
        rawLine: cleanLine
    };
};

export function parseAccountCharacterRow(line: string): CharacterEntry | null {
    const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');
    const trimmedLine = cleanLine.trim();
    if (!trimmedLine) return null;
    if (parseCharacterLoginNotice(trimmedLine)) return null;

    const numberedMatch = trimmedLine.match(numberedCharacterRow);
    if (numberedMatch) {
        const [, index, name, level, race, sublevel, logon, rent] = numberedMatch;
        return {
            index: Number.parseInt(index, 10),
            name,
            level: Number.parseInt(level, 10),
            race,
            sublevel,
            logon,
            rent,
            area: '',
            rawLine: cleanLine
        };
    }

    // Sub can be blank and wizard levels can carry a letter prefix (for
    // example W27). Find Lvl before interpreting the changing Logon text.
    const columns = trimmedLine.match(characterColumns);
    if (!columns) return parseUnlinkedCharacterRow(cleanLine, trimmedLine);

    const [, name, race, rest] = columns;
    const lowerName = name.toLowerCase();
    if (commandNames.has(lowerName)) return null;

    // A character without Race/Sub columns (for example, wizard rows like
    // "Ellessar Mw playing" or "Ellessar Mw 9 secs Valinor free never") puts
    // the level in the race slot and the logon status right after it.
    const directLogon = rest.match(knownLogon);
    if (directLogon) {
        const trailingColumns = rest.slice(directLogon[0].length).trim().split(/\s+/).filter(Boolean);
        return {
            name,
            race: '',
            sublevel: '',
            level: /^\d+$/.test(race) ? Number.parseInt(race, 10) : race,
            logon: directLogon[1],
            area: trailingColumns[0] || '',
            rent: trailingColumns[1] || '',
            rawLine: cleanLine
        };
    }

    const parts = rest.split(/\s+/);
    const hasSublevel = !levelColumn.test(parts[0]);
    const level = parts[hasSublevel ? 1 : 0];
    if (!level || !levelColumn.test(level)) return parseUnlinkedCharacterRow(cleanLine, trimmedLine);
    const sublevel = hasSublevel ? parts[0] : '';
    const remainder = parts.slice(hasSublevel ? 2 : 1).join(' ');
    if (!remainder) return parseUnlinkedCharacterRow(cleanLine, trimmedLine);

    const marker = remainder.match(knownLogon);
    const unknownColumns = remainder.split(/\s+/);
    const logon = marker?.[1] ?? (unknownColumns.length > 2
        ? unknownColumns.slice(0, -2).join(' ') : unknownColumns[0]);
    const trailingColumns = marker
        ? remainder.slice(marker[0].length).trim().split(/\s+/)
        : unknownColumns.slice(unknownColumns.length > 2 ? -2 : 1);
    return {
        name,
        race,
        sublevel,
        level: /^\d+$/.test(level) ? Number.parseInt(level, 10) : level,
        logon,
        area: trailingColumns[0] || '',
        rent: trailingColumns[1] || '',
        rawLine: cleanLine
    };
}
