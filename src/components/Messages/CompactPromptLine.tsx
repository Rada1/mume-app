/** @file CompactPromptLine.tsx — Vitals for the latest Obsidian prompt. */
import React from 'react';
import type { ParsedPromptLayout, PromptFullVitalHint } from '../../utils/promptLineFormat';
import type { PromptVitalPercentages } from '../../utils/promptVitalText';
import type { usePromptScoreReveal } from '../../hooks/usePromptScoreReveal';
import { useActiveCharacter } from '../../stores/useActiveGameState';
import { AsciiFrame } from '../AsciiFrame';
import './CompactPromptLine.css';

const playerVitals = [
    { kind: 'health', label: 'HP', combatLabel: 'HP' },
    { kind: 'mana', label: 'MN', combatLabel: 'Mana' },
    { kind: 'move', label: 'MV', combatLabel: 'Moves' },
] as const;

type ScoreReveal = ReturnType<typeof usePromptScoreReveal>;
// --- Prompt display ---
function PlayerName() {
    return useActiveCharacter();
}

export function CompactPromptLine({ layout, hints, percentages, renderName, scoreEvents, revealedScores, alignedCombat, inCombat, spectated, details, reserveTargetSlots, fallbackPrompt }: {
    layout: ParsedPromptLayout;
    hints: PromptFullVitalHint[];
    percentages?: PromptVitalPercentages;
    renderName: (start: number, end: number, key: string) => React.ReactNode;
    scoreEvents?: ScoreReveal['scoreEvents'];
    revealedScores: ScoreReveal['revealedScores'];
    alignedCombat: boolean;
    inCombat: boolean;
    spectated?: boolean;
    details?: string;
    reserveTargetSlots?: boolean;
    fallbackPrompt?: string;
}) {
    const [flicker, setFlicker] = React.useState<{ target: 'player' | 'opponent'; seq: number } | null>(null);
    React.useEffect(() => {
        if (alignedCombat || typeof window === 'undefined') return;
        let timer: number | undefined;
        const onFlicker = (event: Event) => {
            const target = (event as CustomEvent<{ target?: 'player' | 'opponent' }>).detail?.target;
            if (target !== 'player' && target !== 'opponent') return;
            window.clearTimeout(timer);
            setFlicker(prev => ({ target, seq: (prev?.seq ?? 0) + 1 }));
            timer = window.setTimeout(() => setFlicker(null), 450);
        };
        window.addEventListener('mume:prompt-hit-flicker', onFlicker);
        return () => { window.removeEventListener('mume:prompt-hit-flicker', onFlicker); window.clearTimeout(timer); };
    }, [alignedCombat]);
    const player = playerVitals.map(({ kind, label, combatLabel }) => {
        const vital = layout.conditions.find(condition => condition.vitalKind === kind)
            ?? hints.find(hint => hint.kind === kind);
        if (!vital) return null;

        const statusPercent = 'percent' in vital ? vital.percent : 100;
        const percent = alignedCombat && kind === 'health' ? statusPercent : percentages?.[kind] ?? statusPercent;
        const isPlayerHit = kind === 'health' && flicker?.target === 'player';
        return <React.Fragment key={kind}><span key={isPlayerHit ? `hp-${flicker.seq}` : kind} className={`compact-prompt-vital${scoreEvents ? ' is-clickable' : ''}${isPlayerHit ? ' is-hit-flicker' : ''}`}
            data-vital-slot={kind}
            title={scoreEvents ? `${vital.tooltip} (click to show numbers)` : vital.tooltip}
            role={scoreEvents ? 'button' : undefined} tabIndex={scoreEvents ? 0 : undefined} {...scoreEvents}>
            <span className="compact-prompt-vital-label">{alignedCombat ? combatLabel : label}{reserveTargetSlots ? ':' : null}</span>{' '}
            <span className="prompt-cond-word" data-vital-kind={kind} style={{ '--vital-pct': `${Math.max(0, Math.min(100, percent))}%` } as React.CSSProperties}>
                <span className="compact-prompt-condition">{revealedScores?.[kind] || vital.value}</span>
            </span>
        </span>{' '}</React.Fragment>;
    });
    const hasPlayerVitals = player.some(Boolean);

    const buffer = { label: 'Buffer', start: layout.bufferStartIndex, kind: 'bufferHealth' };
    const opponent = { label: 'Opponent', start: layout.combatSeparatorIndex, kind: 'opponentHealth' };
    const targets = [opponent, buffer].map(({ label, start, kind }) => {
        const vital = layout.conditions.find(condition => condition.vitalKind === kind);
        const roleClass = kind === 'opponentHealth' ? 'compact-prompt-opponent' : 'compact-prompt-buffer';
        if (start === null || !vital) {
            return reserveTargetSlots ? <span className={`compact-prompt-group compact-prompt-target ${roleClass} is-empty-slot`} key={kind}>
                <span className="compact-prompt-name" aria-label={`No ${label.toLowerCase()}`}>—</span>
                <span className="compact-prompt-owner">({label})</span>
            </span> : null;
        }
        const percent = alignedCombat ? vital.percent : percentages?.[vital.vitalKind] ?? vital.percent;
        const isFighting = inCombat && kind === 'opponentHealth';

        const isOpponentHit = kind === 'opponentHealth' && flicker?.target === 'opponent';
        return <span className={`compact-prompt-group compact-prompt-target ${roleClass}`} key={kind}>
            <span className="compact-prompt-name">{renderName(start, vital.colonIndex, kind)}</span>{' '}
            <span className="compact-prompt-vitals">
                <span key={isOpponentHit ? `opp-hp-${flicker.seq}` : 'opp-hp'} className={`compact-prompt-vital${isOpponentHit ? ' is-hit-flicker' : ''}`} title={vital.tooltip}>
                    <span className="compact-prompt-vital-label">HP{reserveTargetSlots ? ':' : null}</span>{' '}
                    <span className="prompt-cond-word" data-vital-kind={kind} style={{ '--vital-pct': `${Math.max(0, Math.min(100, percent))}%` } as React.CSSProperties}>
                        <span className="compact-prompt-condition">{vital.value}</span>
                    </span>
                </span>
                {alignedCombat && <span className="compact-prompt-status"> {kind === 'opponentHealth' ? 'Fighting' : label}</span>}
                {!alignedCombat && !reserveTargetSlots && kind === 'opponentHealth' && playerVitals.slice(1).map(({ kind, label }) => (
                    <span key={kind} className="compact-prompt-vital compact-prompt-vital-unknown"
                        data-vital-slot={kind}
                        title={kind === 'mana' ? 'Opponent mana unknown' : 'Opponent movement unknown'}>
                        <span className="compact-prompt-vital-label">{label}</span>{' '}—
                    </span>
                ))}
            </span>
            {!alignedCombat && <span className={`compact-prompt-owner${isFighting ? ' is-fighting' : ''}`}>
                ({isFighting ? 'Fighting' : label})
            </span>}
        </span>;
    });

    return <span className={`compact-prompt ${alignedCombat ? 'compact-prompt-aligned' : 'compact-prompt-roster'}${reserveTargetSlots ? ' compact-prompt-reserved' : ''}`}>
        {!alignedCombat && <AsciiFrame />}
        {!alignedCombat && !reserveTargetSlots && targets}{' '}
        {(hasPlayerVitals || reserveTargetSlots) && <span className="compact-prompt-group compact-prompt-self">
            {!reserveTargetSlots && <span className="compact-prompt-name">
                {alignedCombat ? <span className="compact-prompt-owner">You</span> : <PlayerName />}
            </span>}{' '}
            <span className="compact-prompt-vitals">{hasPlayerVitals ? player : fallbackPrompt}</span>
            {!alignedCombat && <span className="compact-prompt-owner">{spectated ? '(Spectate)' : '(You)'}</span>}
        </span>}{' '}
        {(alignedCombat || reserveTargetSlots) && targets}
        {details && <span className="compact-prompt-spectate-text">{details}</span>}
    </span>;
}
