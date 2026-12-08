/** @file spectateLogPrompt.test.ts — Regression coverage for observed prompts in the log. */
import { describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { isSnoopedStatusPrompt } from './promptLineFormat';
import { getLatestSpectatePromptIndex } from './spectateLogPrompt';

// --- Spectate prompt cases ---
const prompt = (textRaw: string, isSnoop = true): Message => ({
    id: textRaw, type: 'prompt', html: '', textRaw, timestamp: 0, isSnoop,
});

describe('spectate log prompt', () => {
    it('recognizes a mountain prompt without treating a command echo as a prompt', () => {
        expect(isSnoopedStatusPrompt("o<' CRW XP:279k TP:0>")).toBe(true);
        expect(isSnoopedStatusPrompt('>tell group sure why not')).toBe(false);
        expect(isSnoopedStatusPrompt('A note ends with >')).toBe(false);
    });

    it('keeps the latest status prompt across a bare redraw', () => {
        const status = prompt("o<' CRW HP:Fine XP:279k TP:0>");
        expect(getLatestSpectatePromptIndex([status, prompt('>'), prompt('*[ HP:Healthy>', false)])).toBe(0);
        expect(getLatestSpectatePromptIndex([prompt('>')])).toBe(0);
        expect(getLatestSpectatePromptIndex([prompt('*[ HP:Healthy>', false)])).toBe(-1);
    });
});
