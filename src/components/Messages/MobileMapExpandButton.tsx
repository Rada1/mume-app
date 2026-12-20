/** @file MobileMapExpandButton.tsx — Compact corner button to expand/collapse the mobile minimap. */
import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useMessageLogRender } from '../../context/GameContext';

interface MobileMapExpandButtonProps {
    expanded: boolean;
    onToggle: () => void;
    haptic?: (duration: number) => void;
}

// --- Render Section ---
export const MobileMapExpandButton: React.FC<MobileMapExpandButtonProps> = React.memo(({
    expanded,
    onToggle,
    haptic,
}) => {
    const { gameState } = useMessageLogRender();
    if (gameState !== 'playing') return null;

    const Icon = expanded ? Minimize2 : Maximize2;
    const label = expanded ? 'Collapse map' : 'Expand map';

    return (
        <button
            type="button"
            className="mobile-map-expand-btn"
            aria-label={label}
            title={label}
            aria-pressed={expanded}
            onPointerDown={event => {
                event.stopPropagation();
            }}
            onClick={event => {
                event.stopPropagation();
                haptic?.(12);
                onToggle();
            }}
        >
            <Icon size={13} strokeWidth={2} aria-hidden="true" />
        </button>
    );
});
MobileMapExpandButton.displayName = 'MobileMapExpandButton';
