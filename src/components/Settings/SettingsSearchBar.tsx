/**
 * @file SettingsSearchBar.tsx
 * @description Search input and jump-to-setting dropdown for the Settings modal.
 */

import React from 'react';
import { Search, X } from 'lucide-react';
import { searchSettings, type SettingsSearchEntry } from './settingsSearchIndex';

// --- Props ---

interface SettingsSearchBarProps {
    query: string;
    onQueryChange: (value: string) => void;
    onSelectResult: (entry: SettingsSearchEntry) => void;
}

// --- Component ---

export const SettingsSearchBar: React.FC<SettingsSearchBarProps> = ({
    query,
    onQueryChange,
    onSelectResult,
}) => {
    const trimmed = query.trim();
    const results = React.useMemo(() => searchSettings(trimmed), [trimmed]);

    return (
        <div className="settings-search-wrap">
            <div className="settings-search-bar">
                <Search size={15} className="settings-search-icon" aria-hidden="true" />
                <input
                    type="search"
                    className="settings-search-input"
                    aria-label="Search settings"
                    placeholder="Search settings (e.g. font, prompt, loot, colors, retro)..."
                    value={query}
                    onChange={event => onQueryChange(event.target.value)}
                />
                {query && (
                    <button
                        type="button"
                        className="settings-search-clear"
                        aria-label="Clear settings search"
                        onClick={() => onQueryChange('')}
                    >
                        <X size={14} />
                    </button>
                )}
            </div>

            {trimmed && (
                <div className="settings-search-results" role="listbox" aria-label="Settings search results">
                    {results.length === 0 ? (
                        <div className="settings-search-empty">No matching settings found for “{trimmed}”.</div>
                    ) : (
                        results.map(entry => (
                            <button
                                key={entry.id}
                                type="button"
                                role="option"
                                aria-selected={false}
                                className="settings-search-item"
                                onClick={() => onSelectResult(entry)}
                            >
                                <div className="settings-search-item-top">
                                    <span className="settings-search-item-label">{entry.label}</span>
                                    <span className="settings-search-item-pill">
                                        {entry.sectionLabel ? `${entry.tabLabel} › ${entry.sectionLabel}` : entry.tabLabel}
                                    </span>
                                </div>
                                <span className="settings-search-item-desc">{entry.description}</span>
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};
