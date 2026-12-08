/** @file MobileTerminalFleePad.tsx - Retreat choices shown over the direction pad. */
import React from 'react';
import type { FleePadCommand } from '../../hooks/useMobileFleePad';

// --- Render Section ---
export const MobileTerminalFleePad = ({ active }: { active: FleePadCommand | null }) => (
    <section className="command-tree-branch mobile-terminal-observe-pad" aria-label="Retreat commands">
        <div className="mobile-terminal-observe-grid">
            {([
                ['disengage', 'Disengage', '2 / 1'],
                ['flee', 'Flee', '3 / 1'],
                ['escape', 'Escape', '3 / 2'],
            ] as const).map(([command, label, gridArea]) => (
                <div key={command} data-flee-command={command} style={{ gridArea }}
                    className={`mobile-terminal-observe-cell${active === command ? ' is-active' : ''}`}>
                    <strong>{label}</strong>
                </div>
            ))}
        </div>
    </section>
);
