/**
 * @file PromptLineDisplay.tsx
 * @description Renders MUME prompt lines with softened structural chrome, hover tooltips
 * on light/terrain codes and condition words, health-tier coloring, and a subtle combat separator.
 */

import React, { useMemo } from 'react';
import type { Token } from '../../types';
import type { PromptVitalPercentages } from '../../utils/promptVitalText';
import { getLowVitalPulseDuration } from '../../utils/vitalStatus';
import { getMissingFullVitalHints, getObservedVitalHints, parsePromptLayout } from '../../utils/promptLineFormat';
import { usePromptScoreReveal } from '../../hooks/usePromptScoreReveal';
import { CompactPromptLine } from './CompactPromptLine';
import { PromptVitalBar } from './PromptVitalBar';
import { AsciiFrame } from '../AsciiFrame';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { TokenRenderer } from './TokenRenderer';

export interface PromptLineDisplayProps {
    text: string;
    tokens?: Token[];
    fallbackHtml?: string;
    promptVitalPercentages?: PromptVitalPercentages;
    opponentName?: string | null;
    bufferName?: string | null;
    inCombat?: boolean;
    compact?: boolean;
    frameFallback?: boolean;
    observedStatuses?: Parameters<typeof getObservedVitalHints>[1];
    alignCombatVitals?: boolean;
    executeCommand?: (cmd: string, silent?: boolean) => void;
    triggerHaptic?: (ms: number) => void;
}

const sliceTokensRange = (tokens: Token[], start: number, end: number): Token[] => {
    const result: Token[] = [];
    let offset = 0;

    for (const token of tokens) {
        const len = token.content.length;
        const tokenEnd = offset + len;
        if (tokenEnd <= start) {
            offset = tokenEnd;
            continue;
        }
        if (offset >= end) break;

        const sliceStart = Math.max(0, start - offset);
        const sliceEnd = Math.min(len, end - offset);
        const content = token.content.slice(sliceStart, sliceEnd);
        if (content.length > 0) {
            if (token.type === 'entity' && content !== token.content) {
                result.push({ type: 'text', content });
            } else {
                result.push({ ...token, content });
            }
        }
        offset = tokenEnd;
    }

    return result;
};

export const PromptLineDisplay: React.FC<PromptLineDisplayProps> = ({
    text,
    tokens,
    fallbackHtml,
    promptVitalPercentages,
    opponentName,
    bufferName,
    inCombat = false,
    compact = false,
    frameFallback = false,
    observedStatuses,
    alignCombatVitals = false,
    executeCommand,
    triggerHaptic
}) => {
    const sourceText = useMemo(
        () => (tokens?.length ? tokens.map(t => t.content).join('') : text),
        [text, tokens]
    );

    const layout = useMemo(() => parsePromptLayout(sourceText, opponentName, bufferName), [sourceText, opponentName, bufferName]);
    const canRevealScore = !inCombat && layout.combatSeparatorIndex === null;

    const { revealedScores, scoreEvents } = usePromptScoreReveal(canRevealScore, executeCommand, triggerHaptic);

    const fullVitalHints = useMemo(
        () => frameFallback
            ? getObservedVitalHints(layout, observedStatuses ?? {})
            : getMissingFullVitalHints(layout, promptVitalPercentages),
        [frameFallback, layout, observedStatuses, promptVitalPercentages]
    );

    const hasEnhancements = layout.leadingSymbols.length > 0
        || layout.conditions.length > 0
        || layout.trailingStart < sourceText.trimEnd().length;
    const reserveTargetSlots = useSettingsStore(state =>
        compact && state.isRetroMode && state.isObsidianMode && state.theme === 'dark' && !state.isClassicMode);
    const hasVitals = layout.conditions.length > 0 || fullVitalHints.length > 0;

    if (compact && frameFallback && !hasVitals && !reserveTargetSlots) {
        return <span className="compact-prompt compact-prompt-roster">
            <AsciiFrame />
            <span className="compact-prompt-group">
                <span className="compact-prompt-spectate-text">
                    {tokens?.length || fallbackHtml ? <TokenRenderer tokens={tokens} fallbackHtml={fallbackHtml} /> : text}
                </span>
            </span>
        </span>;
    }

    if (!hasEnhancements && fullVitalHints.length === 0 && !reserveTargetSlots) {
        return (
            <TokenRenderer
                tokens={tokens}
                fallbackHtml={fallbackHtml}
                highlightPromptVitals
                promptVitalPercentages={promptVitalPercentages}
            />
        );
    }

    const renderPlainOrTokens = (start: number, end: number, key: string): React.ReactNode => {
        if (end <= start) return null;
        if (tokens?.length) {
            const sliced = sliceTokensRange(tokens, start, end);
            if (sliced.length === 0) return null;
            return <TokenRenderer key={key} tokens={sliced} />;
        }
        return <React.Fragment key={key}>{sourceText.slice(start, end)}</React.Fragment>;
    };

    const alignedCombat = !compact && alignCombatVitals && layout.combatSeparatorIndex !== null;
    if ((compact || alignedCombat) && (hasVitals || reserveTargetSlots)) {
        return <CompactPromptLine
            layout={layout}
            hints={fullVitalHints}
            percentages={promptVitalPercentages}
            alignedCombat={alignedCombat}
            inCombat={inCombat}
            spectated={frameFallback}
            reserveTargetSlots={reserveTargetSlots}
            fallbackPrompt={reserveTargetSlots && !hasVitals ? sourceText : undefined}
            details={frameFallback && hasVitals ? sourceText.match(/\b(?:XP|TP):\s*[\d.,]+[kKmM]?\b/g)?.join(' ') : undefined}
            renderName={(start, end, key) => {
                const name = sourceText.slice(start, end);
                const content = renderPlainOrTokens(start + name.length - name.trimStart().length, end, key);
                return <span title={name.trim()}>{content}</span>;
            }}
            scoreEvents={canRevealScore ? scoreEvents : undefined}
            revealedScores={canRevealScore ? revealedScores : null}
        />;
    }

    const primaryNodes: React.ReactNode[] = [];
    const combatNodes: React.ReactNode[] = [];
    let inCombatRow = false;
    const pushNode = (node: React.ReactNode) => {
        if (inCombatRow) combatNodes.push(node);
        else primaryNodes.push(node);
    };

    if (layout.leadingSymbols.length > 0) {
        const leadingSpaceEnd = layout.leadingEnd - layout.leadingSymbols.length;
        if (leadingSpaceEnd > 0) {
            primaryNodes.push(<React.Fragment key="lead-ws">{sourceText.slice(0, leadingSpaceEnd)}</React.Fragment>);
        }
        primaryNodes.push(
            <span key="lead-syms" className="prompt-chrome-group">
                {layout.leadingSymbols.map((sym, i) => (
                    <span key={i} className="prompt-chrome-symbol" title={sym.tooltip}>
                        {sym.char}
                    </span>
                ))}
            </span>
        );
        if (fullVitalHints.length > 0 || layout.hasSelfHP || layout.hasSelfMana || layout.hasSelfMove) {
            primaryNodes.push(
                <span key="self-label" className="prompt-self-label" aria-label="You">[YOU]</span>
            );
        }
        if (fullVitalHints.length > 0) {
            primaryNodes.push(
                <span key="full-vitals" className="prompt-full-vitals">
                    {fullVitalHints.map(hint => {
                        const pct = promptVitalPercentages?.[hint.kind] ?? 100;
                        const pulseDuration = getLowVitalPulseDuration(pct);
                        const displayValue = (canRevealScore && revealedScores?.[hint.kind]) || hint.value;
                        return (
                            <span
                                key={hint.kind}
                                className={`prompt-full-vital${canRevealScore ? ' is-clickable' : ''}`}
                                role={canRevealScore ? 'button' : undefined}
                                tabIndex={canRevealScore ? 0 : undefined}
                                title={canRevealScore ? `${hint.tooltip} (click to show numbers)` : hint.tooltip}
                                {...(canRevealScore ? scoreEvents : undefined)}
                            >
                                <span className="prompt-full-vital-label">{hint.label}</span>
                                <span className="prompt-chrome-colon" aria-hidden="true">:</span>
                                <span
                                    className={`prompt-cond-word is-good is-self is-full-hint${pulseDuration ? ' is-low-vital' : ''}`}
                                    data-vital-kind={hint.kind}
                                    style={pulseDuration ? ({ '--low-vital-duration': pulseDuration } as React.CSSProperties) : undefined}
                                >
                                    {displayValue}
                                    <PromptVitalBar percent={pct} />
                                </span>
                            </span>
                        );
                    })}
                </span>
            );
        }
    }

    let cursor = layout.leadingEnd;

    layout.conditions.forEach((cond, idx) => {
        const targetStart = cond.owner === 'buffer' ? layout.bufferStartIndex
            : cond.owner === 'opponent' ? layout.combatSeparatorIndex : null;
        if (targetStart !== null && targetStart >= cursor && targetStart < cond.colonIndex) {
            if (targetStart > cursor) pushNode(renderPlainOrTokens(cursor, targetStart, `prefix-${idx}`));
            inCombatRow = cond.owner === 'opponent';
            if (cond.owner === 'buffer') {
                pushNode(<span key="buffer-tag" className="prompt-combat-vs prompt-buffer-tag" aria-label="Buffing">[BUFFING]</span>);
            }
            const name = sourceText.slice(targetStart, cond.colonIndex);
            cursor = targetStart + name.length - name.trimStart().length;
        }
        if (cond.colonIndex > cursor) {
            pushNode(renderPlainOrTokens(cursor, cond.colonIndex, `seg-${idx}-${cursor}`));
        }
        if (cond.owner === 'opponent' || cond.owner === 'buffer') {
            pushNode(
                <span key={`hp-label-${idx}`} className="prompt-target-hp-label">
                    <span className="prompt-full-vital-label">HP</span>
                    <span className="prompt-chrome-colon" aria-hidden="true">:</span>
                </span>
            );
        } else {
            pushNode(
                <span key={`colon-${idx}`} className="prompt-chrome-colon" aria-hidden="true">:</span>
            );
        }
        const livePct = promptVitalPercentages?.[cond.vitalKind];
        const barPct = Math.max(0, Math.min(100, livePct ?? cond.percent));
        const isSelf = cond.owner === 'self';
        const pulseDuration = isSelf ? getLowVitalPulseDuration(barPct) : null;
        const selfKind = isSelf && (cond.vitalKind === 'health' || cond.vitalKind === 'mana' || cond.vitalKind === 'move')
            ? cond.vitalKind
            : null;
        const isClickableSelf = isSelf && canRevealScore;
        const displayValue = (isClickableSelf && selfKind && revealedScores?.[selfKind]) || cond.value;
        pushNode(
            <span
                key={`cond-${idx}`}
                className={`prompt-cond-word is-${cond.tier} is-${cond.owner}${isClickableSelf ? ' is-clickable' : ''}${pulseDuration ? ' is-low-vital' : ''}`}
                data-vital-kind={cond.vitalKind}
                style={pulseDuration ? ({ '--low-vital-duration': pulseDuration } as React.CSSProperties) : undefined}
                title={isClickableSelf ? `${cond.tooltip} (click to show numbers)` : cond.tooltip}
                role={isClickableSelf ? 'button' : undefined}
                tabIndex={isClickableSelf ? 0 : undefined}
                {...(isClickableSelf ? scoreEvents : undefined)}
            >
                {displayValue}
                <PromptVitalBar percent={barPct} />
            </span>
        );
        cursor = cond.valueEnd;
    });

    if (cursor < layout.trailingStart) {
        pushNode(renderPlainOrTokens(cursor, layout.trailingStart, `seg-tail-${cursor}`));
    }

    const trailingNode = layout.trailingStart < sourceText.trimEnd().length ? (
        <span key="prompt-end" className="prompt-chrome-end" aria-hidden="true">
            {sourceText.slice(layout.trailingStart).trimEnd()}
        </span>
    ) : null;

    if (combatNodes.length > 0) {
        return (
            <span className="prompt-lines is-combat-prompt">
                <span className="prompt-line-combat">
                    <span className="prompt-combat-vs" aria-label="Opponent">[OPPONENT]</span>
                    {combatNodes}
                </span>
                <span className="prompt-line-primary">
                    {primaryNodes}
                    {trailingNode}
                </span>
            </span>
        );
    }

    return <>{primaryNodes}{trailingNode}</>;
};

export default PromptLineDisplay;
