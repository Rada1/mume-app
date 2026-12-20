/** @file obsidianLogHints.ts — Groups server tutorial hints for the Obsidian log. */
import type { Message } from '../types';
import { getGameLogLine, LOG_HINT_HEADER, LOG_HINT_CONTINUATION, splitLogHintInstruction } from './logHintLines';

// --- Hint Parsing ---

const HINT_ABBREVIATION = /^(This command can (?:also )?be abbreviated as:\s*['"])(.+?)(['"]\.?)$/i;

export const isAudibleLogNotice = (message: Message): boolean => {
    const line = getGameLogLine(message) ?? '';
    return /^You (?:hear|smell blood)\b/i.test(line) && !/\bdeath cry\b/i.test(line);
};

export const splitLogHintCommand = (line: string): RegExpMatchArray | null =>
    splitLogHintInstruction(line) ?? line.match(HINT_ABBREVIATION);

// --- Display Projection ---

export function groupObsidianLogHints(messages: Message[]) {
    const visibleMessages: Message[] = [];
    const hintsById = new Map<string, string[]>();
    let activeHint: string[] | undefined;
    let hintIsSnooped = false;
    let pendingBlankStart = visibleMessages.length;

    for (const message of messages) {
        const line = getGameLogLine(message);
        const header = line?.match(LOG_HINT_HEADER);
        if (header) {
            activeHint = header[1] ? [header[1]] : [];
            hintIsSnooped = Boolean(message.isSnoop);
            hintsById.set(message.id, activeHint);
            visibleMessages.push(message);
            pendingBlankStart = visibleMessages.length;
            continue;
        }

        if (activeHint && hintIsSnooped === Boolean(message.isSnoop)) {
            const continuation = line?.match(LOG_HINT_CONTINUATION);
            if (continuation) {
                // Keep blank rows visible until a continuation confirms they belong to this hint.
                visibleMessages.length = pendingBlankStart;
                if (continuation[1]) activeHint.push(continuation[1]);
                continue;
            }
            if (line === '') {
                visibleMessages.push(message);
                continue;
            }
        }

        activeHint = undefined;
        visibleMessages.push(message);
    }

    return { visibleMessages, hintsById };
}
