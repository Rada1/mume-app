/** @file useOpponentCardAlignment.ts — Align the opponent meter with its current defender. */
import { useLayoutEffect, useRef, useState } from 'react';

// --- Logic Section ---
export function useOpponentCardAlignment(bufferGroupId: string | null, rowCount: number) {
    const opponentCardRef = useRef<HTMLElement | null>(null);
    const rosterSectionRef = useRef<HTMLElement | null>(null);
    const bufferRowRef = useRef<HTMLDivElement | null>(null);
    const [opponentTop, setOpponentTop] = useState(0);

    // Reveal a new buffer once, without taking over subsequent manual scrolling.
    useLayoutEffect(() => {
        if (!bufferGroupId) return;
        const section = rosterSectionRef.current;
        const row = bufferRowRef.current;
        if (!section || !row) return;
        const bounds = section.getBoundingClientRect();
        const rowBounds = row.getBoundingClientRect();
        if (rowBounds.top < bounds.top) section.scrollTop += rowBounds.top - bounds.top;
        else if (rowBounds.bottom > bounds.bottom) section.scrollTop += rowBounds.bottom - bounds.bottom;
    }, [bufferGroupId]);

    useLayoutEffect(() => {
        const card = opponentCardRef.current;
        const parent = card?.offsetParent as HTMLElement | null;
        if (!card || !parent) return;
        const target = bufferGroupId
            ? bufferRowRef.current?.querySelector<HTMLElement>('[data-vital="health"] .desktop-combat-roster-meter')
            : parent.querySelector<HTMLElement>('.vital-readout[data-vital-kind="health"] .retro-vital-meter');
        const meter = card.querySelector<HTMLElement>('.desktop-combat-roster-meter');
        if (!target || !meter) { setOpponentTop(0); return; }
        const sync = () => {
            const next = card.offsetTop + target.getBoundingClientRect().top - meter.getBoundingClientRect().top;
            setOpponentTop(Math.max(0, Math.round(next)));
        };
        sync();
        const section = rosterSectionRef.current;
        section?.addEventListener('scroll', sync, { passive: true });
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
        observer?.observe(parent);
        observer?.observe(card);
        observer?.observe(target);
        return () => { section?.removeEventListener('scroll', sync); observer?.disconnect(); };
    }, [bufferGroupId, rowCount]);
    return { opponentCardRef, rosterSectionRef, bufferRowRef, opponentTop };
}
