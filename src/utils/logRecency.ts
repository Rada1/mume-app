/** @file logRecency.ts — Finds the recent output to emphasize in the live log. */
import type { Message } from '../types';

const nonOutputTypes = new Set(['user', 'system', 'prompt', 'gmcp-event', 'snoop-command', 'snoop-vitals']);
// --- Live output ---
function isLogOutput(message: Message): boolean {
    return !message.isEmpty && !message.isSpacer && !nonOutputTypes.has(message.type);
}

function isResponseBoundary(message: Message): boolean {
    return !message.isSnoop && (message.type === 'prompt' || message.type === 'user');
}

export function getLogResponses(visibleMessages: readonly Message[], sourceMessages: readonly Message[]): string[][] {
    const displayed = new Set(visibleMessages.filter(isLogOutput).map(message => message.id));
    const useBatchBoundaries = !sourceMessages.some(isResponseBoundary);
    const responses: string[][] = [];
    let response: string[] | undefined;
    let batchId: Message['batchId'];

    // Read the original stream because the visible log may hide prompts.
    for (const message of sourceMessages) {
        if (isResponseBoundary(message)) response = undefined;
        if (!displayed.has(message.id)) continue;
        if (!response || (useBatchBoundaries && (message.batchId === undefined || message.batchId !== batchId))) {
            response = [];
            responses.push(response);
        }
        response.push(message.id);
        batchId = message.batchId;
    }
    return responses;
}

export function getRecentLogColors(visibleMessages: readonly Message[], sourceMessages: readonly Message[]): ReadonlyMap<string, number> {
    const responses = getLogResponses(visibleMessages, sourceMessages);
    const colors = new Map<string, number>();
    for (const id of responses.at(-2) ?? []) colors.set(id, 0);
    for (const id of responses.at(-1) ?? []) colors.set(id, 0);
    return colors;
}

export function getLogGrayscale(message: Message, recentColors: ReadonlyMap<string, number>): number | undefined {
    if (!isLogOutput(message)) return undefined;
    return (recentColors.get(message.id) ?? 0.9) || undefined;
}
