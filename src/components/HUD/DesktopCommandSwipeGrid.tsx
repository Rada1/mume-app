/** @file DesktopCommandSwipeGrid.tsx — Spatial 3x3 swipe grid + overflow list for desktop command menus. */
import React, { useState } from 'react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { CommandTreeCommandList } from './CommandTreeCommandList';
import './DesktopCommandSwipeGrid.css';

export type DesktopGridSlot = 'center' | SwipeDirection;

const GRID_SLOTS: ReadonlyArray<{ slot: DesktopGridSlot; glyph: string; label: string }> = [
    { slot: 'nw', glyph: '↖', label: 'Up-left' },
    { slot: 'up', glyph: '↑', label: 'Up' },
    { slot: 'ne', glyph: '↗', label: 'Up-right' },
    { slot: 'left', glyph: '←', label: 'Left' },
    { slot: 'center', glyph: '●', label: 'Click' },
    { slot: 'right', glyph: '→', label: 'Right' },
    { slot: 'sw', glyph: '↙', label: 'Down-left' },
    { slot: 'down', glyph: '↓', label: 'Down' },
    { slot: 'se', glyph: '↘', label: 'Down-right' },
];

// --- Spatial 3x3 Grid & Arrange Logic ---
export const DesktopCommandSwipeGrid = ({
    buttons,
    centerCommand,
    swipeCommands,
    arranging,
    tree,
    controller,
    onCommandExecuted,
    beforeChooseCommand,
    onAssignSlot,
}: {
    buttons: CustomButton[];
    centerCommand?: string;
    swipeCommands?: Partial<Record<SwipeDirection, string>>;
    arranging: boolean;
    tree: ReturnType<typeof useCommandTree>;
    controller: ReturnType<typeof useCommandTreeController>;
    onCommandExecuted: () => void;
    beforeChooseCommand: (button: CustomButton) => void;
    onAssignSlot: (button: CustomButton, slot: DesktopGridSlot | null) => void;
}) => {
    const [pickedCommand, setPickedCommand] = useState<CustomButton | null>(null);
    const [pickedSlot, setPickedSlot] = useState<DesktopGridSlot | null>(null);

    const byCommand = new Map(buttons.map(button => [button.command, button]));
    const slotButtons = new Map<DesktopGridSlot, CustomButton>();
    const placedCommands = new Set<string>();

    const centerBtn = centerCommand ? byCommand.get(centerCommand) : undefined;
    if (centerBtn) {
        slotButtons.set('center', centerBtn);
    }
    for (const { slot } of GRID_SLOTS) {
        if (slot === 'center') continue;
        const cmd = swipeCommands?.[slot];
        const btn = cmd ? byCommand.get(cmd) : undefined;
        if (btn && !placedCommands.has(btn.command)) {
            slotButtons.set(slot, btn);
            placedCommands.add(btn.command);
        }
    }

    if (!arranging) {
        for (const { slot } of GRID_SLOTS) {
            if (slot === 'center' || slotButtons.has(slot)) continue;
            const next = buttons.find(button => !placedCommands.has(button.command));
            if (!next) break;
            slotButtons.set(slot, next);
            placedCommands.add(next.command);
        }
    }
    const overflowButtons = buttons.filter(button => !placedCommands.has(button.command));

    const handleSlotArrangeClick = (slot: DesktopGridSlot, existing: CustomButton | undefined) => {
        if (pickedCommand) {
            onAssignSlot(pickedCommand, slot);
            setPickedCommand(null);
            setPickedSlot(null);
            return;
        }
        if (pickedSlot === slot) {
            setPickedSlot(null);
            return;
        }
        if (pickedSlot && existing) {
            onAssignSlot(existing, pickedSlot);
            setPickedSlot(null);
            return;
        }
        if (existing) {
            setPickedCommand(existing);
            setPickedSlot(null);
        } else {
            setPickedSlot(slot);
        }
    };

    const handleOverflowArrangeClick = (button: CustomButton) => {
        if (pickedSlot) {
            onAssignSlot(button, pickedSlot);
            setPickedSlot(null);
            return;
        }
        setPickedCommand(prev => prev?.command === button.command ? null : button);
    };

    return <div className={`desktop-swipe-grid-wrap${arranging ? ' is-arranging' : ''}`}>
        {arranging && (
            <div className="desktop-swipe-arrange-hint">
                {pickedCommand
                    ? `Click a direction slot for "${pickedCommand.label.replace(/%n/g, '').trim()}"`
                    : pickedSlot
                        ? `Click a command to bind to ${GRID_SLOTS.find(s => s.slot === pickedSlot)?.glyph}`
                        : 'Click a command or slot to assign/swap'}
            </div>
        )}
        <div className="desktop-swipe-grid" role="grid" aria-label="Swipe direction grid">
            {GRID_SLOTS.map(({ slot, glyph, label }) => {
                const button = slotButtons.get(slot);
                const isSelected = arranging && (
                    (button && pickedCommand?.command === button.command) || pickedSlot === slot
                );
                if (arranging) {
                    const text = button?.label.replace(/%n/g, '').trim();
                    const color = button ? getCommandTextColor(button.command, button.setId) : undefined;
                    return <div key={slot} className={`desktop-swipe-cell${slot === 'center' ? ' is-center' : ''}${button ? '' : ' is-empty'}${isSelected ? ' is-selected' : ''}`} data-swipe-slot={slot}>
                        <button
                            type="button"
                            className="desktop-swipe-arrange-btn"
                            title={button ? `${label}: ${text}` : `Empty ${label} slot`}
                            aria-pressed={isSelected}
                            onClick={() => handleSlotArrangeClick(slot, button)}
                        >
                            <span className="desktop-swipe-cell-dir" aria-hidden="true">{glyph}</span>
                            <span className="desktop-swipe-arrange-label" style={color ? { color } : undefined}>
                                {text || '—'}
                            </span>
                        </button>
                        {button && slot !== 'center' && (
                            <button
                                type="button"
                                className="desktop-swipe-cell-clear"
                                title={`Unbind ${text}`}
                                aria-label={`Unbind ${text}`}
                                onClick={event => {
                                    event.stopPropagation();
                                    onAssignSlot(button, null);
                                    if (pickedCommand?.command === button.command) setPickedCommand(null);
                                }}
                            >
                                ×
                            </button>
                        )}
                    </div>;
                }

                return <div key={slot} className={`desktop-swipe-cell${slot === 'center' ? ' is-center' : ''}${button ? '' : ' is-empty'}`} data-swipe-slot={slot}>
                    {button ? (
                        <CommandTreeCommandList
                            buttons={[button]}
                            tree={tree}
                            controller={controller}
                            onCommandExecuted={onCommandExecuted}
                            beforeChooseCommand={beforeChooseCommand}
                        />
                    ) : (
                        <span className="desktop-swipe-empty-dash" aria-hidden="true">—</span>
                    )}
                </div>;
            })}
        </div>
        {overflowButtons.length > 0 && (
            <div className="desktop-swipe-overflow">
                <div className="desktop-swipe-overflow-header">More</div>
                <div className="desktop-swipe-overflow-list">
                    {arranging ? overflowButtons.map(button => {
                        const text = button.label.replace(/%n/g, '').trim();
                        const selected = pickedCommand?.command === button.command;
                        return <button
                            key={button.id}
                            type="button"
                            className={`desktop-swipe-overflow-arrange-btn${selected ? ' is-selected' : ''}`}
                            style={{ color: getCommandTextColor(button.command, button.setId) }}
                            aria-pressed={selected}
                            onClick={() => handleOverflowArrangeClick(button)}
                        >
                            {text}
                        </button>;
                    }) : (
                        <CommandTreeCommandList
                            buttons={overflowButtons}
                            tree={tree}
                            controller={controller}
                            onCommandExecuted={onCommandExecuted}
                            beforeChooseCommand={beforeChooseCommand}
                        />
                    )}
                </div>
            </div>
        )}
    </div>;
};
