/** @file coalesceExitDoorMarkers.ts — Join XML exit markers split by ANSI or nested tags. */
import type { Token } from '../types';

// --- Logic Section ---
export function coalesceExitDoorMarkers(tokens: Token[]): Token[] {
    let result: Token[] | undefined;
    for (let i = 1; i < tokens.length - 1; i++) {
        const exit = tokens[i];
        const before = tokens[i - 1];
        const after = tokens[i + 1];
        if (exit.type !== 'entity' || exit.metadata?.category !== 'cat-exit' || !/^[a-z]+$/i.test(exit.content)) continue;
        if ((before.type !== 'text' && before.type !== 'ansi') || (after.type !== 'text' && after.type !== 'ansi')) continue;
        if (!before.classes?.includes('exit-xml-text') || !after.classes?.includes('exit-xml-text')) continue;
        const opening = before.content.slice(-1);
        const closing = after.content[0];
        if (!((opening === '[' && closing === ']') || (opening === '(' && closing === ')') || (opening === '~' && closing === '~'))) continue;
        if (!result) result = tokens.slice();
        result[i - 1] = { ...before, content: before.content.slice(0, -1) };
        result[i] = { ...exit, content: `${opening}${exit.content}${closing}` };
        result[i + 1] = { ...after, content: after.content.slice(1) };
    }
    return result || tokens;
}
