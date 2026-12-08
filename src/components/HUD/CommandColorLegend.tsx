/**
 * @file CommandColorLegend.tsx
 * @description Compact color-key legend explaining semantic command colors.
 */
import React from 'react';
import { COMMAND_COLOR_LEGEND } from '../../utils/swipeCommandColors';
import './CommandColorLegend.css';

// --- Component Section ---

interface CommandColorLegendProps {
    compact?: boolean;
}

export const CommandColorLegend: React.FC<CommandColorLegendProps> = ({ compact = false }) => (
    <div
        className={`command-color-legend${compact ? ' is-compact' : ''}`}
        aria-label="Command color guide"
    >
        <div className="command-color-legend-title">Command Colors</div>
        <div className="command-color-legend-items">
            {COMMAND_COLOR_LEGEND.map(entry => (
                <div
                    key={entry.id}
                    className="command-color-legend-item"
                    title={`${entry.label}: ${entry.examples}`}
                >
                    <span
                        className="command-color-legend-dot"
                        style={{ backgroundColor: entry.color, color: entry.color }}
                        aria-hidden="true"
                    />
                    <span className="command-color-legend-label">{entry.label}</span>
                    {!compact && (
                        <span className="command-color-legend-examples">{entry.examples}</span>
                    )}
                </div>
            ))}
        </div>
    </div>
);
