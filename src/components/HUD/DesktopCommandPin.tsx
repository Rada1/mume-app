/** @file DesktopCommandPin.tsx — Per-command desktop click/swipe direction slot picker. */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SquareCheck, Square } from 'lucide-react';
import type { SwipeDirection } from '../../types';
import { SWIPE_ARROW } from '../../hooks/useDesktopCommandSwipes';
import './DesktopCommandPin.css';

export type DesktopCommandSlot = 'center' | SwipeDirection;

const SLOT_GRID: ReadonlyArray<{ slot: DesktopCommandSlot; glyph: string; title: string }> = [
    { slot: 'nw', glyph: '↖', title: 'Swipe up-left' },
    { slot: 'up', glyph: '↑', title: 'Swipe up' },
    { slot: 'ne', glyph: '↗', title: 'Swipe up-right' },
    { slot: 'left', glyph: '←', title: 'Swipe left' },
    { slot: 'center', glyph: '●', title: 'Default click' },
    { slot: 'right', glyph: '→', title: 'Swipe right' },
    { slot: 'sw', glyph: '↙', title: 'Swipe down-left' },
    { slot: 'down', glyph: '↓', title: 'Swipe down' },
    { slot: 'se', glyph: '↘', title: 'Swipe down-right' },
];

// --- Command row and independent pin / swipe-direction picker ---
export const DesktopCommandPin = ({
    label,
    selected,
    assignedSlot,
    onSelect,
    onAssignSlot,
    children,
}: {
    label: string;
    selected: boolean;
    assignedSlot?: DesktopCommandSlot | null;
    onSelect: () => void;
    onAssignSlot?: (slot: DesktopCommandSlot | null) => void;
    children: React.ReactNode;
}) => {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);

    const activeSlot: DesktopCommandSlot | null = assignedSlot !== undefined
        ? assignedSlot
        : (selected ? 'center' : null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Node)) return;
            if (btnRef.current?.contains(target) || pickerRef.current?.contains(target)) return;
            setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setOpen(false);
            }
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open]);

    const togglePicker = (event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        if (!onAssignSlot) {
            onSelect();
            return;
        }
        if (open) {
            setOpen(false);
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        const width = 94;
        const height = activeSlot && activeSlot !== 'center' ? 116 : 92;
        const left = Math.max(8, Math.min(rect.left - width - 6, window.innerWidth - width - 8));
        const top = Math.max(8, Math.min(rect.top - 24, window.innerHeight - height - 8));
        setPos({ top, left });
        setOpen(true);
    };

    const slotLabel = activeSlot === 'center'
        ? `${label} is the default click action`
        : activeSlot
            ? `${label} is bound to swipe ${activeSlot}`
            : `Assign ${label} to click or swipe direction`;

    return <div className="desktop-command-pin-row">
        <span className="desktop-command-pin-wrap">
            <button
                ref={btnRef}
                type="button"
                className="desktop-command-pin"
                data-slot-assigned={activeSlot ? 'true' : undefined}
                aria-label={onAssignSlot ? `Assign ${label} to click or swipe direction` : `Set ${label} as default click action`}
                title={slotLabel}
                aria-pressed={selected || Boolean(activeSlot)}
                aria-expanded={onAssignSlot ? open : undefined}
                onClick={togglePicker}
            >
                {activeSlot && activeSlot !== 'center'
                    ? <span className="desktop-command-pin-glyph" aria-hidden="true">{SWIPE_ARROW[activeSlot]}</span>
                    : activeSlot === 'center'
                        ? <SquareCheck size={15} aria-hidden="true" />
                        : <Square size={15} aria-hidden="true" />}
            </button>
        </span>
        {children}
        {open && pos && onAssignSlot && createPortal(
            <div
                ref={pickerRef}
                className="desktop-command-slot-picker"
                role="dialog"
                aria-label={`Assign direction for ${label}`}
                style={{ top: pos.top, left: pos.left }}
                onClick={event => event.stopPropagation()}
            >
                <div className="desktop-command-slot-grid">
                    {SLOT_GRID.map(({ slot, glyph, title }) => (
                        <button
                            key={slot}
                            type="button"
                            className="desktop-command-slot-cell"
                            title={`${title}: ${label}`}
                            aria-label={`${title}: ${label}`}
                            aria-pressed={activeSlot === slot}
                            onClick={() => {
                                onAssignSlot(slot);
                                setOpen(false);
                            }}
                        >
                            {glyph}
                        </button>
                    ))}
                </div>
                {activeSlot && activeSlot !== 'center' && (
                    <button
                        type="button"
                        className="desktop-command-slot-clear"
                        onClick={() => {
                            onAssignSlot(null);
                            setOpen(false);
                        }}
                    >
                        Clear
                    </button>
                )}
            </div>,
            document.body
        )}
    </div>;
};
