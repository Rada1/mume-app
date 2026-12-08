/**
 * @file MobileAccountCharacterList.tsx
 * @description Character selection with portrait terminal rows and aligned landscape fields.
 */

// --- Logic Section ---
import React, { FC, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CharacterEntry, MobileAccountCharacterListProps } from '../../types';

const isHighlightedLogon = (logon: string): boolean => {
    const normalized = logon.trim().toLowerCase();
    return normalized === 'no link' || normalized === 'playing';
};

const characterLine = (entry: CharacterEntry): React.ReactNode => {
    const line = entry.rawLine
        || [entry.name, entry.race, entry.sublevel, entry.level, entry.logon, entry.area, entry.rent].filter(Boolean).join('  ');
    if (!isHighlightedLogon(entry.logon)) return line;
    const start = line.toLowerCase().indexOf(entry.logon.toLowerCase(), entry.name.length);
    if (start < 0) return line;
    const end = start + entry.logon.length;
    return <>{line.slice(0, start)}<span className="mobile-account-character-no-link">{line.slice(start, end)}</span>{line.slice(end)}</>;
};

export const MobileAccountCharacterList: FC<MobileAccountCharacterListProps> = ({ accountState, onSelect, onRefresh }) => {
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        listRef.current?.querySelector<HTMLElement>('.mobile-account-character-row.is-selected')?.scrollIntoView?.({ block: 'center' });
    }, [accountState.selectedCharacter?.name, accountState.characters.length]);
    return (
    <div ref={listRef} className="mobile-account-character-list" role="listbox" aria-label="Characters">
        <div className="mobile-account-character-head" aria-hidden="true">
            <span className="mobile-account-character-terminal">Name　 Rce　 Sub　 Lvl　 Logon　 Area　 Rent</span>
            <span className="mobile-account-character-cells">
                {['Name', 'Race', 'Sub', 'Lvl', 'Logon', 'Area', 'Rent'].map(label => <span key={label}>{label}</span>)}
            </span>
        </div>
        {accountState.characters.map(entry => (
            <button
                key={entry.name}
                type="button"
                role="option"
                aria-selected={accountState.selectedCharacter?.name === entry.name}
                className={`mobile-account-character-row${accountState.selectedCharacter?.name === entry.name ? ' is-selected' : ''}`}
                onClick={() => onSelect(entry)}
            >
                <span className="mobile-account-character-terminal">{characterLine(entry)}</span>
                <span className="mobile-account-character-cells">
                    {[entry.name, entry.race, entry.sublevel, entry.level, entry.logon, entry.area, entry.rent].map((value, index) => (
                        <span key={index} title={String(value ?? '')} className={index === 4 && isHighlightedLogon(entry.logon) ? 'mobile-account-character-no-link' : undefined}>
                            {value === undefined || value === '' ? '—' : value}
                        </span>
                    ))}
                </span>
            </button>
        ))}
        {accountState.isGathering && accountState.characters.length === 0 && <div className="mobile-account-empty">Loading characters…</div>}
        {!accountState.isGathering && accountState.characters.length === 0 && (
            <button type="button" className="mobile-account-empty mobile-account-refresh" onClick={onRefresh}>
                <RefreshCw size={16} /> Refresh list
            </button>
        )}
    </div>
    );
};
