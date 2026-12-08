/** @file MobileTerminalFollowPad.tsx - Follow and pursue controls while holding Follow. */
import React from 'react';

// --- Render Section ---
export const MobileTerminalFollowPad = ({ active }: { active: 'follow' | 'pursue' | null }) => (
    <section className="command-tree-branch mobile-terminal-observe-pad" aria-label="Follow commands">
        <div className="mobile-terminal-observe-grid">
            {([['follow', 'Follow', '1 / 3'], ['pursue', 'Pursue', '2 / 3']] as const).map(([command, label, gridArea]) => (
                <div key={command} data-follow-command={command} style={{ gridArea }}
                    className={`mobile-terminal-observe-cell${active === command ? ' is-active' : ''}`}>
                    <strong>{label}</strong>
                </div>
            ))}
        </div>
    </section>
);
