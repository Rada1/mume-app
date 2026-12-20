/** @file ScoreVitalsRegenLine.tsx — Preserves original score line ANSI colors while inserting whole-number (+N) regen modifiers. */
import React from 'react';
import type { Token } from '../../types';
import { useGame, useUI } from '../../context/GameContext';
import { useActiveEffectTimers } from '../../hooks/useActiveEffectTimers';
import { useActiveVitals } from '../../stores/useActiveGameState';
import { stripAnsiCodes } from '../../utils/ansi';
import { calculateRegen } from '../../utils/regenUtils';
import { colorScoreVitalsHtml } from '../../utils/scoreVitalRanges';
import { TokenRenderer } from './TokenRenderer';

// --- Logic Section ---
const SCORE_VITALS_RE = /^(?:You have\s+)?\d+[/(]\d+\)?\s+hits?(?:,?\s+\d+[/(]\d+\)?\s+mana)?,?\s+and\s+\d+[/(]\d+\)?\s+(?:moves|movement points)\.?$/i;

export function isScoreVitalsLine(text: string): boolean {
    return SCORE_VITALS_RE.test(stripAnsiCodes(text).trim());
}

const formatWholeRegen = (value: number) => {
    const rounded = Math.round(value);
    return `${rounded >= 0 ? '+' : ''}${rounded}`;
};

const injectRegenIntoText = (text: string, hp: string, mana: string, move: string): string =>
    text
        .replace(/(\s+)(hits?\b)/i, ` (${hp})$1$2`)
        .replace(/(\s+)(mana\b)/i, ` (${mana})$1$2`)
        .replace(/(\s+)(moves\b|movement points\b)/i, ` (${move})$1$2`);

const injectRegenIntoTokens = (tokens: Token[] | undefined, hp: string, mana: string, move: string): Token[] | undefined => {
    if (!tokens?.length) return tokens;
    return tokens.map(token => {
        if (token.type === 'text' && typeof token.value === 'string') {
            const next = injectRegenIntoText(token.value, hp, mana, move);
            return next === token.value ? token : { ...token, value: next };
        }
        return token;
    });
};

const injectRegenIntoHtml = (html: string, hp: string, mana: string, move: string): string =>
    html
        .replace(/(\s+)(hits?\b)/i, ` <span style="opacity:0.65">(${hp})</span>$1$2`)
        .replace(/(\s+)(mana\b)/i, ` <span style="opacity:0.65">(${mana})</span>$1$2`)
        .replace(/(\s+)(moves\b|movement points\b)/i, ` <span style="opacity:0.65">(${move})</span>$1$2`);

// --- Render Section ---
export const ScoreVitalsRegenLine = ({
    tokens,
    fallbackHtml,
}: {
    tokens?: Token[];
    fallbackHtml: string;
}) => {
    const vitals = useActiveVitals();
    const { characterInfo: gameCharacterInfo } = useGame();
    const { displayEqLines } = useUI();
    const activeTimers = useActiveEffectTimers();
    const character = vitals.characterInfo;

    const regen = React.useMemo(() => calculateRegen({
        equipped: displayEqLines.filter(line => line.isItem).map(line => line.rawText || line.text),
        race: gameCharacterInfo.race || character.race,
        position: vitals.position,
        alertness: vitals.alertness,
        conditions: vitals.conditions,
        age: gameCharacterInfo.age || character.age,
        attributes: gameCharacterInfo.stats,
        timers: activeTimers,
        now: Date.now(),
    }), [
        displayEqLines,
        gameCharacterInfo.race,
        gameCharacterInfo.age,
        gameCharacterInfo.stats,
        character.race,
        character.age,
        vitals.position,
        vitals.alertness,
        vitals.conditions,
        activeTimers,
    ]);

    const hpStr = formatWholeRegen(regen.hp);
    const manaStr = formatWholeRegen(regen.mana);
    const moveStr = formatWholeRegen(regen.move);

    const augmentedTokens = React.useMemo(
        () => injectRegenIntoTokens(tokens, hpStr, manaStr, moveStr),
        [tokens, hpStr, manaStr, moveStr]
    );
    const augmentedHtml = React.useMemo(
        () => (tokens?.length ? fallbackHtml : colorScoreVitalsHtml(injectRegenIntoHtml(fallbackHtml, hpStr, manaStr, moveStr))),
        [tokens, fallbackHtml, hpStr, manaStr, moveStr]
    );

    return (
        <span className="message-content">
            <TokenRenderer tokens={augmentedTokens} fallbackHtml={augmentedHtml} highlightScoreVitals />
        </span>
    );
};
