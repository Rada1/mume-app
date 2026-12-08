/**
 * @file promptLineFormat.test.ts
 * @description Unit tests for parsing MUME prompt leading symbols, condition tiers, tooltips, and combat separator.
 */

import { describe, it, expect } from 'vitest';
import { getMissingFullVitalHints, parsePromptLayout } from './promptLineFormat';

describe('parsePromptLayout', () => {
    it('parses leading light/terrain symbols, combat separator, opponent condition, and trailing arrow', () => {
        const layout = parsePromptLayout('*W a Morgundul orc-guard:Fine>');

        expect(layout.leadingSymbols).toEqual([
            { char: '*', tooltip: 'Light: Bright / Sunlit' },
            { char: 'W', tooltip: 'Terrain: Rapids' }
        ]);
        expect(layout.combatSeparatorIndex).toBe(2);
        expect(layout.conditions).toHaveLength(1);
        expect(layout.conditions[0]).toMatchObject({
            value: 'Fine',
            tier: 'good',
            owner: 'opponent',
            tooltip: 'Opponent health: Fine'
        });
        expect(layout.trailingStart).toBe('*W a Morgundul orc-guard:Fine'.length);
    });

    it('distinguishes self vitals from opponent health and places the separator after self vitals', () => {
        const prompt = '!f HP:Hurt Mana:Cold a huge stone troll:Awful>';
        const layout = parsePromptLayout(prompt);

        expect(layout.leadingSymbols).toEqual([
            { char: '!', tooltip: 'Light: Dark (no light)' },
            { char: 'f', tooltip: 'Terrain: Forest' }
        ]);
        expect(layout.conditions.map(c => [c.value, c.tier, c.owner])).toEqual([
            ['Hurt', 'warn', 'self'],
            ['Cold', 'warn', 'self'],
            ['Awful', 'bad', 'opponent']
        ]);
        expect(prompt.slice(0, layout.combatSeparatorIndex!)).toBe('!f HP:Hurt Mana:Cold');
    });

    it('handles non-combat prompts without adding a combat separator', () => {
        const layout = parsePromptLayout('![>');

        expect(layout.leadingSymbols).toEqual([
            { char: '!', tooltip: 'Light: Dark (no light)' },
            { char: '[', tooltip: 'Terrain: Indoors' }
        ]);
        expect(layout.combatSeparatorIndex).toBeNull();
        expect(layout.conditions).toHaveLength(0);
        expect(layout.trailingStart).toBe(2);
    });

    it('synthesizes subtle full-vital hints only for omitted full player stats', () => {
        const fullCombatLayout = parsePromptLayout('*W a Morgundul orc-guard:Fine>');
        expect(getMissingFullVitalHints(fullCombatLayout, { health: 100, mana: 100, move: 100 }).map(h => `${h.label}:${h.value}`))
            .toEqual(['HP:Healthy', 'MN:Full', 'MV:Fresh']);

        const partialLayout = parsePromptLayout('!f HP:Hurt a huge stone troll:Awful>');
        expect(getMissingFullVitalHints(partialLayout, { health: 65, mana: undefined, move: 100 }).map(h => `${h.label}:${h.value}`))
            .toEqual(['MN:Full', 'MV:Fresh']);
    });

    it('reads the opponent before the buffer in a text-only prompt', () => {
        const prompt = '*W HP:Healthy a Morgundul orc-guard:Fine Elletestmage:Wounded>';
        const layout = parsePromptLayout(prompt);

        expect(layout.conditions.map(c => [c.value, c.owner, c.vitalKind])).toEqual([
            ['Healthy', 'self', 'health'],
            ['Fine', 'opponent', 'opponentHealth'],
            ['Wounded', 'buffer', 'bufferHealth']
        ]);
        expect(prompt.slice(layout.combatSeparatorIndex!, layout.bufferStartIndex!).trim()).toBe('a Morgundul orc-guard:Fine');
        expect(prompt.slice(layout.bufferStartIndex!, layout.trailingStart).trim()).toBe('Elletestmage:Wounded');
    });

    it('uses GMCP identities when their order differs from the text fallback', () => {
        const prompt = '*W Elletestmage:Wounded a Morgundul orc-guard:Fine>';
        for (const [opponent, buffer] of [['morgundul orc-guard', undefined], [undefined, 'ELLETESTMAGE']]) {
            const layout = parsePromptLayout(prompt, opponent, buffer);
            expect(layout.conditions.map(c => c.vitalKind)).toEqual(['bufferHealth', 'opponentHealth']);
            expect(prompt.slice(layout.combatSeparatorIndex!, layout.trailingStart).trim()).toBe('a Morgundul orc-guard:Fine');
        }
    });

    it('never bleeds mode flags or self vitals (e.g. CW HP:Fine) into the opponent or buffer name', () => {
        const prompt = 'o[ CW HP:Fine the Balrog:Wounded Weird:Hurt>';
        const layout = parsePromptLayout(prompt);

        expect(prompt.slice(layout.combatSeparatorIndex!, layout.bufferStartIndex!).trim()).toBe('the Balrog:Wounded');
        expect(prompt.slice(layout.bufferStartIndex!, layout.trailingStart).trim()).toBe('Weird:Hurt');
    });
});
