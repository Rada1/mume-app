/**
 * @file useAnimatedCharacterDetail.ts
 * @description Keeps the character detail panel mounted briefly while animating closed.
 */

// --- Logic Section ---
import { useEffect, useRef, useState } from 'react';
import type { CharacterEntry } from '../types';

export interface AnimatedCharacterDetailState {
    renderedCharacter: CharacterEntry | null;
    isOpen: boolean;
}

export const useAnimatedCharacterDetail = (
    selected: CharacterEntry | null,
    closeDurationMs = 200
): AnimatedCharacterDetailState => {
    const [renderedCharacter, setRenderedCharacter] = useState<CharacterEntry | null>(selected);
    const [isOpen, setIsOpen] = useState<boolean>(Boolean(selected));
    const closeTimerRef = useRef<number | null>(null);
    const rafRef = useRef<number | null>(null);
    const prevSelectedRef = useRef<CharacterEntry | null>(selected);

    useEffect(() => {
        const prev = prevSelectedRef.current;
        prevSelectedRef.current = selected;

        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }

        if (selected) {
            setRenderedCharacter(selected);
            if (!prev) {
                rafRef.current = window.requestAnimationFrame(() => {
                    rafRef.current = window.requestAnimationFrame(() => {
                        rafRef.current = null;
                        setIsOpen(true);
                    });
                });
            } else {
                setIsOpen(true);
            }
            return;
        }

        setIsOpen(false);
        closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            setRenderedCharacter(null);
        }, closeDurationMs);
    }, [selected, closeDurationMs]);

    useEffect(() => () => {
        if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
        if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    }, []);

    return { renderedCharacter, isOpen };
};
