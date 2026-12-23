/** @file MessageColorSettings.tsx — Optional colors for combat and communication messages. */
import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { ToggleRow } from './SettingHelpers';

// --- Logic Section ---
const groups = [
    { label: 'Combat', entries: [
        ['hit', 'Outgoing hits', '#22d3ee'], ['miss', 'Outgoing misses', '#7ba8af'],
        ['damage', 'Incoming hits', '#f87171'], ['avoid', 'Incoming avoids', '#b58b8b'],
    ] },
    { label: 'Communication', entries: [
        ['say', 'Say', '#b8b6f2'], ['tell', 'Tell', '#44ff70'], ['group', 'Group', '#44ff70'],
        ['ask', 'Ask', '#b8b6f2'], ['whisper', 'Whisper', '#b8b6f2'], ['yell', 'Yell', '#c6a0f6'],
        ['shout', 'Shout', '#c6a0f6'], ['narrate', 'Narrate', '#f5f749'],
        ['pray', 'Pray', '#a6b2e8'], ['sing', 'Sing', '#c6a0f6'],
    ] },
];

const eventEntries: Array<[string, string, string]> = [
    ['cc', 'CC lines', '#a90aff'],
    ['healing', 'Healing lines', '#4ade80'],
    ['buffs', 'Buffs lines', '#7abfff'],
    ['door', 'Door lines', '#fb923c'],
    ['enter', 'Enter lines', '#94a3b8'],
    ['exit', 'Exit lines', '#64748b'],
    ['groupmate-hit', 'Groupmate hits', '#38bdf8'],
    ['groupmate-damage', 'Groupmate damage', '#fb7185'],
];

// --- Rendering Section ---
export const MessageColorSettings: React.FC = () => {
    const colors = useSettingsStore(state => state.messageColorOverrides);
    const setColor = useSettingsStore(state => state.setMessageColorOverride);
    const largeEventLines = useSettingsStore(state => state.largeEventLines);
    const setLargeEventLine = useSettingsStore(state => state.setLargeEventLine);
    const actionOnly = useSettingsStore(state => state.combatActionColorOnly);
    const setActionOnly = useSettingsStore(state => state.setCombatActionColorOnly);
    const wordEmphasis = useSettingsStore(state => state.combatWordEmphasis);
    const setWordEmphasis = useSettingsStore(state => state.setCombatWordEmphasis);
    const neutralCommText = useSettingsStore(state => state.neutralCommText);
    const setNeutralCommText = useSettingsStore(state => state.setNeutralCommText);
    const normalLogOpacity = useSettingsStore(state => state.normalLogOpacity);
    const setNormalLogOpacity = useSettingsStore(state => state.setNormalLogOpacity);
    return <section className="setting-group" aria-label="Message colors" style={{ border: '1px solid var(--border-modal)', background: 'var(--bg-panel)', padding: 15, borderRadius: 8, marginBottom: 20 }}>
        <label className="setting-label" style={{ color: 'var(--accent)', fontWeight: 'bold' }}>Message Colors</label>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', margin: '4px 0 10px' }}>Choose colors for combat, event lines, and communication. Default restores the current theme color.</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '10px 0', flexWrap: 'wrap' }}>
            <span>Normal log text opacity</span>
            <input type="range" min="0" max="100" step="5" value={normalLogOpacity} onChange={event => setNormalLogOpacity(Number(event.target.value))} />
            <output>{normalLogOpacity}%</output>
        </label>
        <div style={{ margin: '12px 0' }}>
            <strong>Vital colors</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
                {([['health', 'HP', '#55ff55'], ['mana', 'Mana', '#a78bfa'], ['move', 'Moves', '#38bdf8']] as const).map(([key, label, fallback]) => <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" aria-label={`${label} vital color`} value={colors[`vital-${key}`] || fallback} onChange={event => setColor(`vital-${key}`, event.target.value)} />
                    {label}
                    {colors[`vital-${key}`] && <button type="button" aria-label={`Restore default ${label} vital color`} onClick={() => setColor(`vital-${key}`, null)}>Default</button>}
                </label>)}
            </div>
        </div>
        <ToggleRow label="Color Combat Actions Only" description="Keep surrounding combat text neutral." value={actionOnly} onToggle={() => setActionOnly(!actionOnly)} />
        <ToggleRow label="Emphasize Combat Hit Words" description="Bold hit words and italicize adverbs in combat messages." value={wordEmphasis} onToggle={() => setWordEmphasis(!wordEmphasis)} />
        <ToggleRow label="Neutral Communication Phrases" description="Show phrases like ‘tells you’ in the normal log text color while keeping message bubbles colored." value={neutralCommText} onToggle={() => setNeutralCommText(!neutralCommText)} />
        <div style={{ marginTop: 10 }}>
            <strong style={{ fontSize: '0.8rem' }}>Event Lines</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 14px', marginTop: 6 }}>
                {eventEntries.map(([key, label, fallback]) => {
                    const activeColor = colors[key];
                    const enabled = Boolean(activeColor);
                    const isCustom = Boolean(activeColor && activeColor.toLowerCase() !== fallback.toLowerCase());
                    return <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem' }}>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`Toggle ${label} color`}
                            onClick={() => setColor(key, enabled ? null : fallback)}
                            style={{
                                width: 32, height: 18, borderRadius: 999, border: '1px solid var(--border-modal)',
                                background: enabled ? 'var(--accent)' : 'var(--bg-main)', position: 'relative', cursor: 'pointer', flexShrink: 0, padding: 0,
                            }}
                        >
                            <span style={{
                                position: 'absolute', top: 2, left: enabled ? 16 : 2, width: 12, height: 12,
                                borderRadius: '50%', background: '#fff', transition: 'left 0.15s ease',
                            }} />
                        </button>
                        <input aria-label={`${label} color`} type="color" value={activeColor || fallback} onChange={event => setColor(key, event.target.value)} />
                        <span>{label}</span>
                        <button type="button" role="switch" aria-label={`Bold and large ${label}`} aria-checked={Boolean(largeEventLines[key])} disabled={!enabled} onClick={() => setLargeEventLine(key, !largeEventLines[key])}>Bold / large {largeEventLines[key] ? 'On' : 'Off'}</button>
                        {isCustom && <button type="button" onClick={() => setColor(key, fallback)} aria-label={`Restore default ${label} color`}>Default</button>}
                    </div>;
                })}
            </div>
        </div>
        {groups.map(group => <div key={group.label} style={{ marginTop: 10 }}>
            <strong style={{ fontSize: '0.8rem' }}>{group.label}</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '6px 14px', marginTop: 6 }}>
                {group.entries.map(([key, label, fallback]) => <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem' }}>
                    <input aria-label={`${label} color`} type="color" value={colors[key] || fallback} onChange={event => setColor(key, event.target.value)} />
                    <span>{label}</span>
                    {group.label === 'Combat' && <button type="button" role="switch" aria-label={`Bold and large ${label}`} aria-checked={Boolean(largeEventLines[key])} onClick={() => setLargeEventLine(key, !largeEventLines[key])}>Bold / large {largeEventLines[key] ? 'On' : 'Off'}</button>}
                    {colors[key] && <button type="button" onClick={() => setColor(key, null)} aria-label={`Restore default ${label} color`}>Default</button>}
                </div>)}
            </div>
        </div>)}
    </section>;
};
