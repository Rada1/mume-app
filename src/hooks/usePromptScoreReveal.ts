/** @file usePromptScoreReveal.ts — Temporarily reveals numeric prompt vitals. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getActiveVitals } from '../stores/useActiveGameState';

// --- Score reveal ---
type SelfVitalKind = 'health' | 'mana' | 'move';
type RevealedVitalScores = Partial<Record<SelfVitalKind, string>>;

const SCORE_REVEAL_DURATION_MS = 2000;

const formatVitalPair = (current: number, max: number): string | undefined => {
    if (max > 0) return `${current}/${max}`;
    if (current > 0) return String(current);
    return undefined;
};

export function usePromptScoreReveal(
    canRevealScore: boolean,
    executeCommand?: (cmd: string, silent?: boolean) => void,
    triggerHaptic?: (ms: number) => void
) {
    const [revealedScores, setRevealedScores] = useState<RevealedVitalScores | null>(null);
    const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!canRevealScore && revealedScores) {
            setRevealedScores(null);
            if (revealTimerRef.current) {
                clearTimeout(revealTimerRef.current);
                revealTimerRef.current = null;
            }
        }
    }, [canRevealScore, revealedScores]);

    useEffect(() => () => {
        if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    }, []);

    const handleSelfVitalPointerDown = useCallback((event: React.SyntheticEvent) => {
        event.stopPropagation();
        event.preventDefault();
    }, []);

    const handleSelfVitalPointerUp = useCallback((event: React.SyntheticEvent) => {
        event.stopPropagation();
    }, []);

    const handleSelfVitalClick = useCallback((event: React.MouseEvent | React.KeyboardEvent) => {
        event.stopPropagation();
        if (!canRevealScore) return;
        triggerHaptic?.(10);
        const vitals = getActiveVitals();
        const nextScores: RevealedVitalScores = {
            health: formatVitalPair(vitals.hp, vitals.maxHp),
            mana: formatVitalPair(vitals.mana, vitals.maxMana),
            move: formatVitalPair(vitals.move, vitals.maxMove)
        };
        if (vitals.maxHp <= 0 && executeCommand) {
            executeCommand('score', true);
        }
        if (nextScores.health || nextScores.mana || nextScores.move) {
            setRevealedScores(nextScores);
            if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
            revealTimerRef.current = setTimeout(() => {
                setRevealedScores(null);
                revealTimerRef.current = null;
            }, SCORE_REVEAL_DURATION_MS);
        }
    }, [canRevealScore, executeCommand, triggerHaptic]);

    const handleSelfVitalKeyDown = useCallback((event: React.KeyboardEvent) => {
        if (!canRevealScore) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handleSelfVitalClick(event);
        }
    }, [canRevealScore, handleSelfVitalClick]);

    return { revealedScores,
        scoreEvents: {
            onMouseDown: handleSelfVitalPointerDown, onMouseUp: handleSelfVitalPointerUp,
            onPointerDown: handleSelfVitalPointerDown, onPointerUp: handleSelfVitalPointerUp,
            onTouchStart: handleSelfVitalPointerUp, onClick: handleSelfVitalClick, onKeyDown: handleSelfVitalKeyDown
        }
    };
}
