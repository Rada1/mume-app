/** @file accountCharacterLoginNotice.ts — Recognize server restrictions on entering a character. */
import type { AccountState } from '../types';

// --- Character entry feedback ---
export function parseCharacterLoginNotice(line: string): AccountState['characterLoginNotice'] | undefined {
    const message = line.replace(/\x1b\[[0-9;]*m/g, '').trim();
    if (/\b(?:must|need to|have to)\s+wait\b/i.test(message)
        && /\b(?:log(?:ging)?\s*(?:in|on)|enter(?:ing)?|play(?:ing)?)\b/i.test(message)
        && /\bcharacter\b/i.test(message)) return { kind: 'wait', message };
    if (/\b(?:character|account)\b/i.test(message)
        && /\b(?:already|another|other|currently)\b/i.test(message)
        && /\b(?:logged\s*(?:in|on)|online|playing|in\s+(?:the\s+)?game)\b/i.test(message)) {
        return { kind: 'online', message };
    }
    return undefined;
}
