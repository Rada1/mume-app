/**
 * @file combatMessageCollapse.test.ts
 * @description Unit tests for collapsing body-part/damage tails and verbose avoid/miss combat lines.
 */

import { describe, it, expect } from 'vitest';
import { formatCombatLineTokens } from '../hooks/GameParser/combatLineTokens';
import { getCollapsedCombatTokens } from './combatMessageCollapse';
import { EntityToken, Token } from '../types';

const textOf = (tokens: Token[]) => tokens.map(t => t.content).join('');
const hasClass = (token: Token, className: string) =>
    (token.type === 'text' || token.type === 'ansi') && Boolean(token.classes?.includes(className));

const makeEntity = (content: string, id: string, context: string): EntityToken => ({
    type: 'entity',
    content,
    entityId: id,
    metadata: { context },
});

describe('getCollapsedCombatTokens', () => {
    it.each([
        ['A grey spider avoids being bashed by Tenderheart (th) who loses his balance.', 'A grey spider avoids being bashed by Tenderheart (th)'],
        ['An orc is incapacitated and will slowly die, if not aided.', 'An orc is incapacitated'],
        ["You dodge a bash from an orc and it stumbles and loses it's balance.", 'You dodge a bash from an orc'],
    ])('shortens the outcome in %s', (content, expected) => {
        const result = getCollapsedCombatTokens({ tokens: [{ type: 'text', content }] });
        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe(expected);
    });

    it('shortens bash with the original actor and target tokens', () => {
        const actor = makeEntity('Tenderheart', 'ally-1', 'Tenderheart');
        const target = makeEntity('the ork bodyguard', 'orc-1', 'bodyguard');
        const result = getCollapsedCombatTokens({ tokens: [
            actor, { type: 'text', content: ' (th) sends ' }, target,
            { type: 'text', content: ' sprawling with a powerful bash.' },
        ] });
        expect(textOf(result.collapsedTokens)).toBe('Tenderheart (th) bashes the ork bodyguard');
        expect(result.collapsedTokens).toContainEqual(actor);
        expect(result.collapsedTokens).toContainEqual(target);
        expect(textOf(getCollapsedCombatTokens({ tokens: [
            { type: 'text', content: 'You send the ork bodyguard sprawling with a powerful bash.' },
        ] }).collapsedTokens)).toBe('You bash the ork bodyguard');
    });

    it('shortens distinctive spell results without losing the target or a lethal outcome', () => {
        const target = makeEntity('an orc', 'orc-1', 'orc');
        const result = getCollapsedCombatTokens({ tokens: [
            { type: 'text', content: 'Your fireball hits ' }, target,
            { type: 'text', content: ' with full force, causing an immediate death.' },
        ] });
        expect(textOf(result.collapsedTokens)).toBe('Fireball kills an orc');
        expect(result.collapsedTokens).toContainEqual(target);
        expect(getCollapsedCombatTokens({ tokens: [
            { type: 'text', content: 'You burn a letter.' },
        ] }).isCollapsible).toBe(false);
    });

    it('collapses outgoing hit anatomy and damage flavor while keeping verb and entity tokens', () => {
        const formatted = formatCombatLineTokens([
            { type: 'text', content: 'You lightly hit ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: "'s right hand and tickle it." }
        ], true);

        const result = getCollapsedCombatTokens({
            isCombat: true,
            isHitImpact: true,
            tokens: formatted
        });

        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe('You lightly hit a Morgundul orc-guard');
        expect(result.collapsedTokens.some(t => t.type === 'entity' && t.content === 'Morgundul orc-guard')).toBe(true);
        expect(result.collapsedTokens.some(t => hasClass(t, 'combat-verb-player') && t.content === 'hit')).toBe(true);
    });

    it('collapses outgoing hits ending with a body part and no extra clause', () => {
        const formatted = formatCombatLineTokens([
            { type: 'text', content: 'You pierce ' },
            makeEntity('a huge stone troll', 'troll-1', 'troll'),
            { type: 'text', content: "'s body." }
        ], true);

        const result = getCollapsedCombatTokens({
            isCombat: true,
            isHitImpact: true,
            tokens: formatted
        });

        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe('You pierce a huge stone troll');
    });

    it('collapses hits with post-body-part strength adverbs like very hard / extremely hard', () => {
        const veryHard = formatCombatLineTokens([
            { type: 'text', content: 'You pound ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: "'s left foot very hard." }
        ], true);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, isHitImpact: true, tokens: veryHard }).collapsedTokens))
            .toBe('You pound a Morgundul orc-guard');

        const extremelyHard = formatCombatLineTokens([
            { type: 'text', content: 'You pound ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: "'s body extremely hard and shatter it." }
        ], true);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, isHitImpact: true, tokens: extremelyHard }).collapsedTokens))
            .toBe('You pound a Morgundul orc-guard');
    });

    it('collapses incoming hits on your body part to end with you', () => {
        const formatted = formatCombatLineTokens([
            makeEntity('A Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: ' strongly slashes your left arm and wounds it.' }
        ], true);

        const result = getCollapsedCombatTokens({
            isCombat: true,
            isDamageImpact: true,
            tokens: formatted
        });

        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe('A Morgundul orc-guard strongly slashes you');
        expect(result.collapsedTokens.some(t => hasClass(t, 'combat-verb-incoming') && t.content === 'slashes')).toBe(true);
        const lastToken = result.collapsedTokens[result.collapsedTokens.length - 1];
        expect(lastToken.content).toBe('you');
        expect(hasClass(lastToken, 'combat-dimmed')).toBe(true);
    });

    it('collapses possessive apostrophe without trailing s', () => {
        const formatted = formatCombatLineTokens([
            { type: 'text', content: "You barely hit James' left foot and tickle it." }
        ], true);

        const result = getCollapsedCombatTokens({
            isCombat: true,
            tokens: formatted
        });

        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe('You barely hit James');
    });

    it('shortens opponent parry/dodge avoid messages while keeping entity and defense verb tokens', () => {
        const formatted = formatCombatLineTokens([
            { type: 'text', content: 'You try to hit ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: ', but he parries successfully.' }
        ], false);

        const result = getCollapsedCombatTokens({
            isCombat: true,
            tokens: formatted
        });

        expect(result.isCollapsible).toBe(true);
        expect(textOf(result.collapsedTokens)).toBe('A Morgundul orc-guard parries you');
        expect(result.collapsedTokens.some(t => t.type === 'entity' && t.content === 'Morgundul orc-guard')).toBe(true);
        expect(result.collapsedTokens.some(t => hasClass(t, 'combat-verb') && t.content === 'parries')).toBe(true);
    });

    it('shortens player parry/dodge and miss messages cleanly', () => {
        const playerParry = formatCombatLineTokens([
            makeEntity('A Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: ' tries to stab you, but your parry is successful.' }
        ], false);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, tokens: playerParry }).collapsedTokens))
            .toBe('You parry a Morgundul orc-guard');

        const oppMiss = formatCombatLineTokens([
            makeEntity('A huge stone troll', 'troll-1', 'troll'),
            { type: 'text', content: ' tries to hit you, but misses.' }
        ], false);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, tokens: oppMiss }).collapsedTokens))
            .toBe('A huge stone troll misses you');

        const playerMiss = formatCombatLineTokens([
            { type: 'text', content: 'You try to hit ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: ', but miss.' }
        ], false);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, tokens: playerMiss }).collapsedTokens))
            .toBe('You miss a Morgundul orc-guard');

        const oppDodgeAttempt = formatCombatLineTokens([
            makeEntity('A Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: ' swiftly dodges your attempt to pierce him.' }
        ], false);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, tokens: oppDodgeAttempt }).collapsedTokens))
            .toBe('A Morgundul orc-guard swiftly dodges you');

        const playerDodgeAttempt = formatCombatLineTokens([
            { type: 'text', content: 'You swiftly dodge ' },
            makeEntity('a Morgundul orc-guard', 'orc-1', 'orc-guard'),
            { type: 'text', content: "'s attempt to hit you." }
        ], false);
        expect(textOf(getCollapsedCombatTokens({ isCombat: true, tokens: playerDodgeAttempt }).collapsedTokens))
            .toBe('You swiftly dodge a Morgundul orc-guard');
    });

    it('does not collapse telegraphs, RIP lines, or non-combat lines', () => {
        const telegraphTokens: Token[] = [
            { type: 'text', content: 'A huge stone troll looms overhead, ready to crush your body.' }
        ];
        expect(getCollapsedCombatTokens({ isCombat: true, tokens: telegraphTokens }).isCollapsible).toBe(false);

        const nonCombatTokens: Token[] = [
            { type: 'text', content: "You examine a Morgundul orc-guard's right hand." }
        ];
        expect(getCollapsedCombatTokens({ isCombat: false, tokens: nonCombatTokens }).isCollapsible).toBe(false);

        const ripTokens: Token[] = [
            { type: 'text', content: "You cleave a Morgundul orc-guard's head and shatter it!" }
        ];
        expect(getCollapsedCombatTokens({ isCombat: true, isRipMessage: true, tokens: ripTokens }).isCollapsible).toBe(false);
    });
});
