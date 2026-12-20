/** @file MobileTerminalSwipeGrid.tsx - Show a tile's actual swipe assignments in compass order. */
import React from 'react';
import { Crosshair } from 'lucide-react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { getTerminalCommandShortLabel, TERMINAL_DIR_ARROWS } from '../../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../../utils/mobileTerminalVerbGroups';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { isCommandTreeOffensiveTargetAction } from '../../utils/commandTreeCurrentTarget';

// --- Dedicated inventory, social and mount workflows keep their own layouts. ---
export const supportsDeckPreview = (id: MobileTerminalTile['id']) =>
    !['take', 'mount', 'loot', 'chat', 'inventory', 'equipped'].includes(id);

const SLOTS: Array<SwipeDirection | 'center'> = ['nw', 'up', 'ne', 'left', 'center', 'right', 'sw', 'down', 'se'];

// --- Swipe Assignment Grid ---
export const MobileTerminalSwipeGrid = ({ tile, getSwipeCommand, selectedCommand, onSelect, isDisabled, isVisible = () => true, hoveredCommand = null, hasTarget = false, activeDirection, oneHanded, onCargo }: {
    tile: MobileTerminalTile | SuggestedTerminalTile; getSwipeCommand: (tile: MobileTerminalTile, direction: SwipeDirection) => CustomButton | null;
    selectedCommand: CustomButton | null; onSelect: (command: CustomButton, event: React.MouseEvent<HTMLButtonElement>) => void;
    isDisabled: (command: CustomButton) => boolean;
    isVisible?: (command: CustomButton) => boolean;
    hoveredCommand?: string | null;
    hasTarget?: boolean;
    oneHanded?: boolean;
    activeDirection?: SwipeDirection | 'center' | null;
    onCargo?: () => void;
}) => {
    const primary = ('suggestedCommand' in tile && tile.suggestedCommand)
        || tile.commands.find(item => item.command === tile.button.command)
        || (tile.id === 'skills' && !tile.button.command ? null : tile.commands[0]);
    const cargoOrder: SwipeDirection[] = ['sw', 'se', 'nw', 'ne', 'up', 'down', 'left', 'right'];
    const cargoSlot = tile.id === 'mount' && onCargo ? cargoOrder.find(dir => !getSwipeCommand(tile, dir)) : null;
    return <div className={oneHanded ? "mobile-terminal-swipe-grid is-single-column" : "mobile-terminal-swipe-grid"} role="group" aria-label="Swipe direction commands">
    {SLOTS.map(slot => {
        const command = slot === 'center' ? primary : getSwipeCommand(tile, slot);
        const selected = activeDirection !== undefined ? activeDirection === slot
            : command?.command === selectedCommand?.command && (slot === 'center' || command?.command !== primary?.command);
        if (tile.id === 'mount' && slot === cargoSlot && onCargo) return <button key={slot} type="button" data-terminal-cargo="true" data-swipe-hovered={hoveredCommand === '__mount_cargo__' || undefined} onClick={onCargo}>Cargo</button>;
        return command && isVisible(command) ? <button key={slot} type="button" data-direction={slot} data-terminal-verb={command.command} data-swipe-hovered={(activeDirection !== undefined ? activeDirection === slot : hoveredCommand === command.command) || undefined} disabled={isDisabled(command)}
            style={{ color: tile.id === 'fight' ? tile.accent : tile.id === 'skills' || tile.id === 'spells' ? getTerminalAbilityGroup(command).color : getCommandTextColor(command.command, command.setId) }}
            aria-label={`${slot}: ${getTerminalCommandShortLabel(command)}`}
            aria-pressed={selected} onClick={event => onSelect(command, event)}>
            {slot !== 'center' && <small aria-hidden="true">{TERMINAL_DIR_ARROWS[slot]}</small>}
            <span>{getTerminalCommandShortLabel(command)}{hasTarget && isCommandTreeOffensiveTargetAction(command) && <Crosshair size={11} aria-label="Current target" style={{ verticalAlign: 'middle', marginLeft: 3 }} />}</span>
        </button> : <div key={slot} className="mobile-terminal-swipe-empty" aria-label={`${slot}: unassigned`} />;
    })}
    {tile.id === 'mount' && onCargo && !cargoSlot && <button type="button" data-terminal-cargo="true" data-swipe-hovered={hoveredCommand === '__mount_cargo__' || undefined} onClick={onCargo}>Cargo</button>}
</div>;
};
