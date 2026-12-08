/** @file MobileTerminalBinder.tsx — 3x3 compass + command list editor for customizing a tile's tap and 8-way swipe bindings. */
import React from 'react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { getTerminalCommandShortLabel } from '../../utils/mobileTerminalDeck';
import { getCommandTextColor } from '../../utils/swipeCommandColors';

export type BindSlotKey = 'center' | SwipeDirection;

export const BINDER_SLOTS: ReadonlyArray<{ key: BindSlotKey; arrow: string; label: string }> = [
    { key: 'nw', arrow: '↖', label: 'NW' },
    { key: 'up', arrow: '↑', label: 'N' },
    { key: 'ne', arrow: '↗', label: 'NE' },
    { key: 'left', arrow: '←', label: 'W' },
    { key: 'center', arrow: '•', label: 'TAP' },
    { key: 'right', arrow: '→', label: 'E' },
    { key: 'sw', arrow: '↙', label: 'SW' },
    { key: 'down', arrow: '↓', label: 'S' },
    { key: 'se', arrow: '↘', label: 'SE' },
];

interface MobileTerminalBinderProps {
    tile: MobileTerminalTile;
    selectedSlot: BindSlotKey;
    onSelectSlot: (slot: BindSlotKey) => void;
    onAssignCommand: (slot: BindSlotKey, cmd: CustomButton) => void;
}

// --- 3x3 Compass & Command List Binder ---
export const MobileTerminalBinder: React.FC<MobileTerminalBinderProps> = ({
    tile,
    selectedSlot,
    onSelectSlot,
    onAssignCommand,
}) => {
    const getBoundCommandStr = (slot: BindSlotKey): string | undefined =>
        slot === 'center' ? tile.button.command : tile.button.swipeCommands?.[slot];

    const slotMeta = BINDER_SLOTS.find(s => s.key === selectedSlot) || BINDER_SLOTS[4];
    const currentAssigned = getBoundCommandStr(selectedSlot);

    return (
        <section className="command-tree-branch mobile-terminal-binder" aria-label={`Bind ${tile.label} tap and swipe commands`}>
            <div className="mobile-terminal-binder-compass">
                <div className="mobile-terminal-binder-hint">1. Pick tap or swipe slot</div>
                <div className="mobile-terminal-binder-grid">
                    {BINDER_SLOTS.map(slot => {
                        const cmdStr = getBoundCommandStr(slot.key);
                        const cmdObj = cmdStr ? tile.commands.find(c => c.command === cmdStr) : undefined;
                        const label = cmdObj ? getTerminalCommandShortLabel(cmdObj) : '—';
                        const color = cmdObj ? getCommandTextColor(cmdObj.command, cmdObj.setId) : undefined;
                        const isSelected = selectedSlot === slot.key;
                        return (
                            <button
                                key={slot.key}
                                type="button"
                                className={`mobile-terminal-bind-cell${slot.key === 'center' ? ' is-center' : ''}${isSelected ? ' is-selected' : ''}`}
                                onClick={() => onSelectSlot(slot.key)}
                            >
                                <span className="mobile-terminal-bind-dir">
                                    {slot.arrow}{slot.key === 'center' ? ' TAP' : ''}
                                </span>
                                <span className={`mobile-terminal-bind-cmd${cmdObj ? '' : ' is-empty'}`} style={color ? { color } : undefined}>
                                    {label}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="mobile-terminal-binder-list">
                <div className="mobile-terminal-col-hdr">2. Assign to {slotMeta.arrow} {slotMeta.label}</div>
                <div className="mobile-terminal-col-body">
                    {tile.commands.length === 0 ? (
                        <p className="mobile-terminal-empty">No commands available.</p>
                    ) : (
                        tile.commands.map(cmd => {
                            const isCur = currentAssigned === cmd.command;
                            const assignedSlot = BINDER_SLOTS.find(s => getBoundCommandStr(s.key) === cmd.command);
                            const color = getCommandTextColor(cmd.command, cmd.setId);
                            return (
                                <button
                                    key={cmd.id || cmd.command}
                                    type="button"
                                    className={`mobile-terminal-row${isCur ? ' is-selected' : ''}`}
                                    onClick={() => onAssignCommand(selectedSlot, cmd)}
                                >
                                    <span className="mobile-terminal-row-main" style={{ color }}>
                                        {isCur ? '› ' : '  '}{getTerminalCommandShortLabel(cmd)}
                                    </span>
                                    {assignedSlot && <span className="mobile-terminal-row-glyph">{assignedSlot.arrow}</span>}
                                </button>
                            );
                        })
                    )}
                </div>
            </div>
        </section>
    );
};
