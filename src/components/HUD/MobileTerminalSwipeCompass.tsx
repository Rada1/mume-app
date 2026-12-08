/** @file MobileTerminalSwipeCompass.tsx — Un-occluded 3x3 8-way retro swipe compass rendered in the map pane while dragging. */
import React from 'react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { getTerminalCommandShortLabel, TERMINAL_DIR_ARROWS } from '../../utils/mobileTerminalDeck';

interface MobileTerminalSwipeCompassProps {
    tile: MobileTerminalTile;
    direction: SwipeDirection | 'center';
    getSwipeCommand: (tile: MobileTerminalTile, dir: SwipeDirection) => CustomButton | null;
}

const COMPASS_LAYOUT: Array<SwipeDirection | 'center'> = [
    'nw', 'up', 'ne',
    'left', 'center', 'right',
    'sw', 'down', 'se',
];

// --- Compass Component ---
export const MobileTerminalSwipeCompass: React.FC<MobileTerminalSwipeCompassProps> = ({
    tile,
    direction,
    getSwipeCommand,
}) => {
    const centerCmd = tile.commands.find(entry => entry.command === tile.button.command) || tile.commands[0];
    const centerLabel = centerCmd ? getTerminalCommandShortLabel(centerCmd) : tile.label;

    return (
        <section className="command-tree-branch terminal-inline-popover is-ability-side-branch mobile-terminal-compass-branch" aria-label={`${tile.label} swipe compass`}>
            <header className="mobile-terminal-compass-header">
                <span style={{ color: tile.accent }}>{tile.label}</span>
                <small>drag · hold</small>
            </header>
            <div className="mobile-terminal-compass-grid">
                {COMPASS_LAYOUT.map(slot => {
                    const isLit = direction === slot;
                    if (slot === 'center') {
                        return (
                            <div key="center" className={`mobile-terminal-compass-cell is-center${isLit ? ' is-lit' : ''}`}>
                                <small>TAP</small>
                                <strong style={isLit ? undefined : { color: tile.accent }}>{centerLabel}</strong>
                            </div>
                        );
                    }
                    const match = getSwipeCommand(tile, slot);
                    if (!match) return <div key={slot} className="mobile-terminal-compass-cell is-empty" aria-hidden="true" />;
                    return (
                        <div key={slot} className={`mobile-terminal-compass-cell${isLit ? ' is-lit' : ''}`}>
                            <span className="mobile-terminal-compass-arrow">{TERMINAL_DIR_ARROWS[slot]}</span>
                            <span className="mobile-terminal-compass-label">{getTerminalCommandShortLabel(match)}</span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
};
