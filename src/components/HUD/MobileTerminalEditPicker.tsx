/** @file MobileTerminalEditPicker.tsx - Select a filter tile or assign commands to its swipe slots. */
import React, { useState } from 'react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { getTerminalCommandShortLabel } from '../../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../../utils/mobileTerminalVerbGroups';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import './MobileTerminalEditPicker.css';

type Slot = SwipeDirection | 'center';
const SLOTS: Slot[] = ['nw', 'up', 'ne', 'left', 'center', 'right', 'sw', 'down', 'se'];

// --- Edit surface ---
export const MobileTerminalEditPicker = ({ tile, choices, onChooseTile, onAssign }: {
    tile?: SuggestedTerminalTile; choices?: SuggestedTerminalTile[];
    onChooseTile?: (tile: SuggestedTerminalTile) => void; onAssign?: (slot: Slot, button: CustomButton) => void;
}) => {
    const [slot, setSlot] = useState<Slot | null>(null);
    const colorFor = (command: CustomButton) => tile?.id === 'skills' || tile?.id === 'spells'
        ? getTerminalAbilityGroup(command).color : getCommandTextColor(command.command, command.setId);
    return <section className="command-tree-branch mobile-terminal-edit-picker" aria-label={tile ? 'Edit tile commands' : 'Choose a tile'}>
        <div className="mobile-terminal-edit-list">
            {!tile ? choices?.map(option => <button key={option.suggestedKey} type="button" style={{ color: option.suggestedAccent }}
                onClick={() => onChooseTile?.(option)}>{option.suggestedLabel}</button>)
                : slot ? <><button type="button" onClick={() => setSlot(null)}>← Back</button>{tile.commands.map(command =>
                    <button key={command.id} type="button" style={{ color: colorFor(command) }} onClick={() => {
                        onAssign?.(slot, command); setSlot(null);
                    }}>{getTerminalCommandShortLabel(command)}</button>)}</>
                    : <div className="mobile-terminal-edit-grid">{SLOTS.map(direction => {
                        const raw = direction === 'center' ? tile.button.command : tile.button.swipeCommands?.[direction];
                        const command = tile.commands.find(item => item.command === raw);
                        return <button key={direction} type="button" aria-label={`Edit ${direction}${command ? `: ${getTerminalCommandShortLabel(command)}` : ': unassigned'}`}
                            style={{ color: command ? colorFor(command) : undefined }} onClick={() => setSlot(direction)}>
                            {command ? getTerminalCommandShortLabel(command) : '+'}
                        </button>;
                    })}</div>}
        </div>
    </section>;
};
