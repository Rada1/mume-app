/** @file CommandTreeDirectionPad.tsx — Spatial 3x3 direction pad for directional command targets (Look, Scout, Doors). */
import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp } from 'lucide-react';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { heldTargetPreviewRef } from '../../utils/heldTargetPreview';
import './CommandTreeDirectionPad.css';

// --- Direction Normalization ---
type DirKey = 'u' | 'n' | 'w' | 'e' | 's' | 'd';

const DIR_SLOTS: ReadonlyArray<{ key: DirKey; label: string; area: string; col: number; row: number; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }> = [
    { key: 'u', label: 'Up', area: 'dir-u', col: 1, row: 1, icon: ChevronsUp },
    { key: 'n', label: 'North', area: 'dir-n', col: 2, row: 1, icon: ArrowUp },
    { key: 'w', label: 'West', area: 'dir-w', col: 1, row: 2, icon: ArrowLeft },
    { key: 'e', label: 'East', area: 'dir-e', col: 3, row: 2, icon: ArrowRight },
    { key: 's', label: 'South', area: 'dir-s', col: 2, row: 3, icon: ArrowDown },
    { key: 'd', label: 'Down', area: 'dir-d', col: 3, row: 3, icon: ChevronsDown },
];

const DIR_MAP: Record<string, DirKey> = {
    n: 'n', north: 'n',
    s: 's', south: 's',
    e: 'e', east: 'e',
    w: 'w', west: 'w',
    u: 'u', up: 'u',
    d: 'd', down: 'd',
};

export const getEntryDirectionKey = (entry: CommandActionTargetEntry): DirKey | null => {
    const candidates = [entry.keyword, entry.context, entry.label];
    for (const raw of candidates) {
        if (!raw) continue;
        const normalized = raw.trim().toLowerCase();
        if (DIR_MAP[normalized]) return DIR_MAP[normalized];
        const lastWord = normalized.split(/\s+/).pop() || '';
        if (DIR_MAP[lastWord] && (entry.group === 'exits' || entry.category === 'cat-exit' || entry.hasDoor)) {
            return DIR_MAP[lastWord];
        }
    }
    return null;
};

export const isDirectionalEntryList = (entries: CommandActionTargetEntry[]): boolean =>
    entries.length > 0 && entries.every(entry => (entry.group === 'exits' || entry.category === 'cat-exit') && getEntryDirectionKey(entry) !== null);

// --- Render Section ---
export const CommandTreeDirectionPad = ({
    entries,
    ariaLabel,
    disabled = false,
    highlightedTargetId,
    onPreview,
    onSelect,
}: {
    entries: CommandActionTargetEntry[];
    ariaLabel: string;
    disabled?: boolean;
    highlightedTargetId?: string;
    onPreview: (entry: CommandActionTargetEntry) => void;
    onSelect: (entry: CommandActionTargetEntry, event: React.MouseEvent<HTMLButtonElement>) => void;
}) => {
    const byDir = new Map<DirKey, CommandActionTargetEntry>();
    entries.forEach(entry => {
        const dir = getEntryDirectionKey(entry);
        if (dir && !byDir.has(dir)) byDir.set(dir, entry);
    });

    return (
        <div
            className="command-tree-direction-pad movement-pad"
            role="group"
            aria-label={ariaLabel}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gridTemplateRows: 'repeat(3, minmax(46px, 1fr))', gap: '5px' }}
        >
            {DIR_SLOTS.map(slot => {
                const entry = byDir.get(slot.key);
                const Icon = slot.icon;
                const cellStyle: React.CSSProperties = { gridColumn: slot.col, gridRow: slot.row };
                if (!entry) {
                    return (
                        <button
                            key={slot.key}
                            type="button"
                            className={`command-tree-direction-cell ${slot.area} is-unavailable`}
                            style={cellStyle}
                            disabled
                            aria-label={`${slot.label} (unavailable)`}
                        >
                            <Icon size={15} strokeWidth={2} aria-hidden="true" />
                            <span>{slot.label}</span>
                        </button>
                    );
                }
                return (
                    <button
                        key={slot.key}
                        type="button"
                        data-menu-item="true"
                        data-tutorial-highlight={!disabled && entry.id === highlightedTargetId || undefined}
                        ref={heldTargetPreviewRef(() => onPreview(entry))}
                        className={`command-tree-direction-cell command-tree-row ${slot.area}`}
                        style={cellStyle}
                        disabled={disabled}
                        title={entry.label}
                        aria-label={entry.label}
                        onPointerEnter={event => { if (event.pointerType === 'mouse') onPreview(entry); }}
                        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) onPreview(entry); }}
                        onClick={event => onSelect(entry, event)}
                    >
                        <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>{slot.label}</span>
                    </button>
                );
            })}
        </div>
    );
};
