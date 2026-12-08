/** @file spectateLogPrompt.ts — Selects a docked prompt from the observed output. */
import type { Message } from '../types';

// --- Prompt selection ---
export function getLatestSpectatePromptIndex(messages: readonly Message[]): number {
    let fallback = -1;
    for (let index = messages.length - 1; index >= 0; index--) {
        const message = messages[index];
        if (message.type !== 'prompt' || !message.isSnoop) continue;
        const text = (message.textOnly || message.textRaw).trim();
        if (text && text !== '>') return index;
        if (fallback < 0) fallback = index;
    }
    return fallback;
}
