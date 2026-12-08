/** @file ObsidianLogHint.tsx — Displays a grouped tutorial hint in the message log. */
import React from 'react';
import { splitLogHintCommand } from '../../utils/obsidianLogHints';

// --- Log Hint ---

export function ObsidianLogHint({ lines }: { lines: string[] }) {
    return (
        <div className="obsidian-log-hint">
            <div className="obsidian-log-hint-label">Hint</div>
            {lines.map((line, index) => {
                const command = splitLogHintCommand(line);
                return (
                    <div key={index} className="obsidian-log-hint-line">
                        {command ? (
                            <><span>{command[1]}</span><strong>{command[2]}</strong><span>{command[3]}</span></>
                        ) : <span>{line}</span>}
                    </div>
                );
            })}
        </div>
    );
}
