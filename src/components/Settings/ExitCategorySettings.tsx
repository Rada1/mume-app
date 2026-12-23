/** @file ExitCategorySettings.tsx — Inline exit appearance and action settings. */
import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { getInlineGlowColor, toCategoryId } from '../../utils/inlineActionModel';
import { fromThemeLinkedColorInput, toColorInputHex } from '../../utils/themeLinkedColors';
import CategoryTraitCards from './CategoryTraitCards';
import { ToggleRow } from './SettingHelpers';

// --- Logic Section ---
export const ExitCategorySettings: React.FC = () => {
    const { categoryOverrides, setCategoryOverrides, customTraits, setCustomTraits, theme, exitColorMatchesMap, setExitColorMatchesMap } = useSettingsStore();
    const color = getInlineGlowColor('cat-exit', categoryOverrides, {}, theme) || '#ffffff';
    const setColor = (value: string) => setCategoryOverrides(previous => {
        const existing = previous.find(entry => toCategoryId(entry.id) === 'cat-exit');
        const updated = { ...(existing || { id: 'cat-exit', kind: 'exit' as const }), color: fromThemeLinkedColorInput(value, theme) };
        return existing ? previous.map(entry => entry === existing ? updated : entry) : [...previous, updated];
    });

    // --- Render Section ---
    return <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <input aria-label="Exit color" type="color" value={toColorInputHex(color)} onChange={event => setColor(event.target.value)} style={{ width: 20, height: 20, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }} />
            <div style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>Exits</div>
        </div>
        <div style={{ fontSize: '0.65rem', opacity: 0.6, marginBottom: '4px' }}>Room exit directions</div>
        <ToggleRow label="Match destination terrain" description="Use the map terrain color of the room beyond each exit." value={exitColorMatchesMap} onToggle={() => setExitColorMatchesMap(!exitColorMatchesMap)} />
        <CategoryTraitCards categoryId="cat-exit" kind="exit" categoryOverrides={categoryOverrides} setCategoryOverrides={setCategoryOverrides} customTraits={customTraits} setCustomTraits={setCustomTraits} />
    </div>;
};
