/** @file PromptConditionGroups.tsx — Compact affect readout and full list. */
import { useId } from 'react';
import { createPortal } from 'react-dom';
import { useAffectSlot } from '../../hooks/useAffectSlot';
import './PromptConditionGroups.css';

// --- Character readout ---
export function PromptConditionGroups() {
    const id = useId();
    const slot = useAffectSlot();
    const { entries, inlineEntries, passiveCount, hasExpiring } = slot;
    if (!entries.length) return null;
    return <>
        <button type="button" className="affect-slot"
            aria-label="Show all affects"
            title="Click to view all active affects"
            aria-expanded={slot.open} popoverTarget={id}>
            {inlineEntries.map(entry => (
                <span key={entry.key} className="affect-pill" data-rank={entry.rank} data-riding={entry.key === 'riding' || undefined}>
                    {entry.label}{entry.duration && entry.rank === 2 ? ` ${entry.duration}` : ''}
                </span>
            ))}
            {passiveCount > 0 && (
                <span className="affect-count" data-expiring={hasExpiring || undefined}>+{passiveCount}</span>
            )}
        </button>
        {createPortal(<section id={id} popover="auto" className="affect-list" aria-label="Active affects"
            onToggle={event => slot.setOpen(event.currentTarget.matches(':popover-open'))}>
            <header>Active affects ({entries.length})
                <button type="button" popoverTarget={id} popoverTargetAction="hide">[Close]</button>
            </header>
            <ul>{entries.map(entry => <li key={entry.key} data-rank={entry.rank}>
                {entry.label} <time>{entry.duration}</time>
            </li>)}</ul>
            {entries.some(entry => entry.duration.startsWith('~')) && <small>~ estimated time remaining</small>}
        </section>, document.body)}
    </>;
}
