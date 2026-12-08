/**
 * @file exitInlineUtils.ts
 * @description Parses MUME exit tokens and door markers for inline log exit buttons.
 */

import type React from 'react';
import type { AnsiToken, EntityToken, TextToken, Token } from '../types';
import { normalizeExitKey } from './gmcpExitUtils';

// --- Direction Maps ---
export const EXIT_DIRECTION_FULL: Readonly<Record<string, string>> = {
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west',
    u: 'up',
    d: 'down',
    ne: 'northeast',
    nw: 'northwest',
    se: 'southeast',
    sw: 'southwest',
};

const DIRECTION_WORDS = 'northeast|northwest|southeast|southwest|north|south|east|west|up|down';
const EXIT_SEGMENT_REGEX = new RegExp(
    `(\\((?:${DIRECTION_WORDS})\\)|\\[(?:${DIRECTION_WORDS})\\]|\\{(?:${DIRECTION_WORDS})\\}|#(?:${DIRECTION_WORDS})#|=(?:${DIRECTION_WORDS})=|~(?:${DIRECTION_WORDS})~|-(?:${DIRECTION_WORDS})-|\\/(?:${DIRECTION_WORDS})\\\\|\\\\(?:${DIRECTION_WORDS})\\/|\\b(?:${DIRECTION_WORDS})\\b)`,
    'gi'
);

export interface ParsedExitTokenInfo {
    shortDir: string;
    fullDir: string;
    hasDoor?: boolean;
    isClosed?: boolean;
}

// --- Parsing Helpers ---
export const parseExitTokenInfo = (raw: string, explicitDir?: string): ParsedExitTokenInfo | null => {
    const trimmed = raw.trim();
    const dirWord = explicitDir?.trim()
        || trimmed.match(new RegExp(`(${DIRECTION_WORDS})`, 'i'))?.[1];
    if (!dirWord) return null;

    const shortDir = normalizeExitKey(dirWord);
    const fullDir = EXIT_DIRECTION_FULL[shortDir];
    if (!fullDir) return null;

    let hasDoor: boolean | undefined;
    let isClosed: boolean | undefined;
    if (/^\(.+\)$/.test(trimmed)) {
        hasDoor = true;
        isClosed = false;
    } else if (/^\[.+\]$/.test(trimmed) || /^\{.+\}$/.test(trimmed)) {
        hasDoor = true;
        isClosed = true;
    }
    return { shortDir, fullDir, hasDoor, isClosed };
};

export const tokenizeExitTextSegment = (
    content: string,
    style: React.CSSProperties,
    isMagicText: boolean
): Token[] | null => {
    if (!content) return null;
    EXIT_SEGMENT_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    const tokens: Token[] = [];
    const hasStyle = Object.keys(style).length > 0;
    const baseClasses = isMagicText ? ['magic-text', 'exit-xml-text'] : ['exit-xml-text'];

    const pushPlain = (segment: string) => {
        if (!segment) return;
        if (hasStyle) {
            tokens.push({ type: 'ansi', content: segment, style: { ...style }, classes: [...baseClasses] } as AnsiToken);
        } else {
            tokens.push({ type: 'text', content: segment, classes: [...baseClasses] } as TextToken);
        }
    };

    while ((match = EXIT_SEGMENT_REGEX.exec(content)) !== null) {
        const matchedText = match[0];
        const info = parseExitTokenInfo(matchedText);
        if (!info) continue;

        if (match.index > lastIndex) {
            pushPlain(content.slice(lastIndex, match.index));
        }

        const extraClasses = isMagicText ? ['exit-inline-btn', 'magic-text'] : ['exit-inline-btn'];
        tokens.push({
            type: 'entity',
            content: matchedText,
            entityId: `room-exit:${info.shortDir}`,
            metadata: {
                kind: 'exit',
                category: 'cat-exit',
                context: info.shortDir,
                location: 'room',
                action: 'menu',
                style: { ...style },
                hasDoor: info.hasDoor,
                isClosed: info.isClosed,
                extraClasses,
            },
        } as EntityToken);

        lastIndex = match.index + matchedText.length;
    }

    if (tokens.length === 0) return null;
    if (lastIndex < content.length) {
        pushPlain(content.slice(lastIndex));
    }
    return tokens;
};
