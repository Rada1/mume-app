/** @file MobileTerminalSwipeGrid.tsx - Show a tile's actual swipe assignments in compass order. */
import React from 'react';
import { Crosshair, Repeat } from 'lucide-react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { getTerminalCommandShortLabel } from '../../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../../utils/mobileTerminalVerbGroups';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { isCommandTreeOffensiveTargetAction } from '../../utils/commandTreeCurrentTarget';

const SLOTS: Array<SwipeDirection | 'center'> = ['nw', 'up', 'ne', 'left', 'center', 'right', 'sw', 'down', 'se'];

// --- Swipe Assignment Grid ---
export const MobileTerminalSwipeGrid = ({ tile, getSwipeCommand, selectedCommand, onSelect, isDisabled, isVisible = () => true, hoveredCommand = null, hasTarget = false, onCargo }: {
    tile: MobileTerminalTile; getSwipeCommand: (tile: MobileTerminalTile, direction: SwipeDirection) => CustomButton | null;
    selectedCommand: CustomButton | null; onSelect: (command: CustomButton, event: React.MouseEvent<HTMLButtonElement>) => void;
    isDisabled: (command: CustomButton) => boolean;
    isVisible?: (command: CustomButton) => boolean;
    hoveredCommand?: string | null;
    hasTarget?: boolean;
    onCargo?: () => void;
}) => <div className="mobile-terminal-swipe-grid" role="group" aria-label="Swipe direction commands">
    {SLOTS.map(slot => {
        const command = slot === 'center' ? tile.commands.find(item => item.command === tile.button.command) || null : getSwipeCommand(tile, slot);
        const cargoSlot = (['sw', 'se', 'nw', 'ne', 'up', 'down', 'left', 'right'] as SwipeDirection[]).find(direction => !getSwipeCommand(tile, direction));
        if (tile.id === 'mount' && slot === cargoSlot && onCargo) return <button key={slot} type="button" data-terminal-cargo="true" data-swipe-hovered={hoveredCommand === '__mount_cargo__' || undefined} onClick={onCargo}>Cargo</button>;
        return command && isVisible(command) ? <button key={slot} type="button" data-terminal-verb={command.command} data-swipe-hovered={hoveredCommand === command.command || undefined} disabled={isDisabled(command)}
            style={{ color: tile.id === 'skills' || tile.id === 'spells' ? getTerminalAbilityGroup(command).color : getCommandTextColor(command.command, command.setId) }}
            aria-label={`${slot}: ${getTerminalCommandShortLabel(command)}`}
            aria-pressed={selectedCommand?.command === command.command} onClick={event => onSelect(command, event)}>
            <span>{slot === 'center' && tile.id !== 'mount' ? <Repeat size={16} aria-hidden="true" /> : getTerminalCommandShortLabel(command)}{hasTarget && isCommandTreeOffensiveTargetAction(command) && <Crosshair size={11} aria-label="Current target" style={{ verticalAlign: 'middle', marginLeft: 3 }} />}</span>
        </button> : <div key={slot} className="mobile-terminal-swipe-empty" aria-label={`${slot}: unassigned`} />;
    })}
    {tile.id === 'mount' && onCargo && (['sw', 'se', 'nw', 'ne', 'up', 'down', 'left', 'right'] as SwipeDirection[]).every(direction => Boolean(getSwipeCommand(tile, direction))) && <button type="button" data-terminal-cargo="true" data-swipe-hovered={hoveredCommand === '__mount_cargo__' || undefined} onClick={onCargo}>Cargo</button>}
</div>;
