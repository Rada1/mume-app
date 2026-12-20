/**
 * @file MobileAccountCharacterList.tsx
 * @description Character selection with portrait terminal rows, aligned landscape fields, and shared filter/sort.
 */

// --- Logic Section ---
import React, { FC, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CharacterEntry, MobileAccountCharacterListProps } from '../../types';

type SortMode = 'recent' | 'name' | 'level';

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

const numericLevel = (level: string | number): number => {
    const parsed = parseInt(String(level).replace(/[^\d]/g, ''), 10);
    return Number.isNaN(parsed) ? 0 : parsed;
};

export const MobileAccountCharacterList: FC<MobileAccountCharacterListProps> = ({ accountState, onSelect, onPlay, onRefresh }) => {
    const listRef = useRef<HTMLDivElement>(null);
    const [filterText, setFilterText] = useState('');
    const [sortMode, setSortMode] = useState<SortMode>('recent');

    const visibleCharacters = useMemo(() => {
        const query = filterText.trim().toLowerCase();
        const indexed = accountState.characters.map((entry, idx) => ({ entry, index: idx + 1 }));
        const filtered = query
            ? indexed.filter(({ entry }) =>
                entry.name.toLowerCase().includes(query)
                || entry.race.toLowerCase().includes(query)
                || entry.area.toLowerCase().includes(query)
            )
            : indexed;
        if (sortMode === 'name') {
            return [...filtered].sort((a, b) => a.entry.name.localeCompare(b.entry.name));
        }
        if (sortMode === 'level') {
            return [...filtered].sort((a, b) => numericLevel(b.entry.level) - numericLevel(a.entry.level));
        }
        return filtered;
    }, [accountState.characters, filterText, sortMode]);

    useEffect(() => {
        const list = listRef.current;
        const selected = list?.querySelector<HTMLElement>('.mobile-account-character-row.is-selected');
        if (!list || !selected) return;
        const listBounds = list.getBoundingClientRect();
        const rowBounds = selected.getBoundingClientRect();
        if (rowBounds.top < listBounds.top) list.scrollTop -= listBounds.top - rowBounds.top;
        else if (rowBounds.bottom > listBounds.bottom) list.scrollTop += rowBounds.bottom - listBounds.bottom;
    }, [accountState.selectedCharacter?.name, accountState.characters.length]);

    return (
        <div ref={listRef} className="mobile-account-character-list" role="listbox" aria-label="Characters">
            {accountState.characters.length > 0 && (
                <div className="mobile-account-filter-bar">
                    <label className="mobile-account-filter-input-wrap">
                        <span aria-hidden="true">/</span>
                        <input
                            type="text"
                            value={filterText}
                            onChange={event => setFilterText(event.target.value)}
                            placeholder="Filter characters..."
                            aria-label="Filter characters"
                        />
                    </label>
                    <div className="mobile-account-sort-group" role="group" aria-label="Sort characters">
                        {([
                            ['recent', 'Recent'],
                            ['name', 'Name'],
                            ['level', 'Level']
                        ] as const).map(([mode, label]) => (
                            <button
                                key={mode}
                                type="button"
                                className={`mobile-account-sort-btn${sortMode === mode ? ' is-active' : ''}`}
                                onClick={() => setSortMode(mode)}
                            >
                                [{label}]
                            </button>
                        ))}
                        <span className="mobile-account-char-count">{visibleCharacters.length} chars</span>
                    </div>
                </div>
            )}
            <div className="mobile-account-character-head" aria-hidden="true">
                <span className="mobile-account-character-terminal">Name　 Rce　 Sub　 Lvl　 Logon　 Area　 Rent</span>
                <span className="mobile-account-character-cells">
                    <span className="mobile-account-char-index">#</span>
                    {['Name', 'Race', 'Sub', 'Lvl', 'Logon', 'Area', 'Rent'].map(label => <span key={label}>{label}</span>)}
                </span>
            </div>
            {visibleCharacters.map(({ entry, index }) => (
                <button
                    key={entry.name}
                    type="button"
                    role="option"
                    aria-label={entry.rawLine || [entry.name, entry.race, entry.sublevel, entry.level, entry.logon, entry.area, entry.rent].filter(Boolean).join('  ')}
                    aria-selected={accountState.selectedCharacter?.name === entry.name}
                    className={`mobile-account-character-row${accountState.selectedCharacter?.name === entry.name ? ' is-selected' : ''}`}
                    onClick={() => onSelect(entry)}
                    onDoubleClick={() => onPlay?.(entry)}
                >
                    <span className="mobile-account-character-terminal">{characterLine(entry)}</span>
                    <span className="mobile-account-character-cells">
                        <span className="mobile-account-char-index">{index}</span>
                        {[entry.name, entry.race, entry.sublevel, entry.level, entry.logon, entry.area, entry.rent].map((value, cellIndex) => (
                            <span key={cellIndex} title={String(value ?? '')} className={cellIndex === 4 && isHighlightedLogon(entry.logon) ? 'mobile-account-character-no-link' : undefined}>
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
