/**
 * @file AppearanceSettings.tsx
 * @description Visual style, theme/palette, typography, layout, effects, and collapsible fine-tuning sections.
 */

import React from 'react';
import FontSizeSetting from './FontSizeSetting';
import { SegmentedControl, SettingsAccordion, SettingsCard, ToggleRow } from './SettingHelpers';
import { ImmersionFineTuning } from './ImmersionFineTuning';
import { useSettingsStore, type RetroColorPalette } from '../../stores/useSettingsStore';
import type { UiMode } from '../../types';

// --- Types ---

type ClientStyle = 'regular' | 'obsidian' | 'retro';

interface AppearanceSettingsProps {
    fontFamily: string;
    setFontFamily: (val: string) => void;
    logFontSize: number;
    logFontSizePx: number;
    setLogFontSize: (v: number | ((prev: number) => number)) => void;
    isImmersionMode: boolean;
    setIsImmersionMode: (val: boolean) => void;
    isPerformanceMode: boolean;
    setIsPerformanceMode: (val: boolean) => void;
    expandedSection?: string | null;
}

// --- Component ---

export const AppearanceSettings: React.FC<AppearanceSettingsProps> = ({
    fontFamily,
    setFontFamily,
    logFontSize,
    logFontSizePx,
    setLogFontSize,
    isImmersionMode,
    setIsImmersionMode,
    isPerformanceMode,
    setIsPerformanceMode,
    expandedSection,
}) => {
    const theme = useSettingsStore(s => s.theme);
    const setTheme = useSettingsStore(s => s.setTheme);
    const isObsidianMode = useSettingsStore(s => s.isObsidianMode);
    const setIsObsidianMode = useSettingsStore(s => s.setIsObsidianMode);
    const isRetroMode = useSettingsStore(s => s.isRetroMode);
    const setIsRetroMode = useSettingsStore(s => s.setIsRetroMode);
    const retroColorPalette = useSettingsStore(s => s.retroColorPalette);
    const setRetroColorPalette = useSettingsStore(s => s.setRetroColorPalette);
    const uiMode = useSettingsStore(s => s.uiMode);
    const setUiMode = useSettingsStore(s => s.setUiMode);
    const showCharacterStatus = useSettingsStore(s => s.retroShowCharacterStatus);
    const setShowCharacterStatus = useSettingsStore(s => s.setRetroShowCharacterStatus);
    const mobileDeck = useSettingsStore(s => s.retroMobileTerminalDeck);
    const setMobileDeck = useSettingsStore(s => s.setRetroMobileTerminalDeck);
    const isReadabilityMode = useSettingsStore(s => s.isReadabilityMode);
    const setIsReadabilityMode = useSettingsStore(s => s.setIsReadabilityMode);
    const oneHandedMode = useSettingsStore(s => s.oneHandedMode);
    const setOneHandedMode = useSettingsStore(s => s.setOneHandedMode);
    const mobileSlimMode = useSettingsStore(s => s.mobileSlimMode);
    const setMobileSlimMode = useSettingsStore(s => s.setMobileSlimMode);
    const retroPanelContainers = useSettingsStore(s => s.retroPanelContainers);
    const setRetroPanelContainers = useSettingsStore(s => s.setRetroPanelContainers);
    const retroDottedUnderlines = useSettingsStore(s => s.retroInlineButtonDottedUnderlines);
    const setRetroDottedUnderlines = useSettingsStore(s => s.setRetroInlineButtonDottedUnderlines);
    const retroLargeRoomNames = useSettingsStore(s => s.retroLargeRoomNames);
    const setRetroLargeRoomNames = useSettingsStore(s => s.setRetroLargeRoomNames);
    const retroLargeInlineElements = useSettingsStore(s => s.retroLargeInlineElements);
    const setRetroLargeInlineElements = useSettingsStore(s => s.setRetroLargeInlineElements);
    const retroStickyRoomName = useSettingsStore(s => s.retroStickyRoomName);
    const setRetroStickyRoomName = useSettingsStore(s => s.setRetroStickyRoomName);

    const activeStyle: ClientStyle = isRetroMode ? 'retro' : isObsidianMode ? 'obsidian' : 'regular';
    const handleStyleChange = (next: ClientStyle) => {
        if (next === 'regular') setIsObsidianMode(false);
        else if (next === 'obsidian') setIsObsidianMode(true);
        else setIsRetroMode(true);
    };

    return (
        <>
            <SettingsCard
                title="Client Style & Theme"
                subtitle="Pick your visual style and color palette in one place."
            >
                <SegmentedControl<ClientStyle>
                    first
                    label="Client Style"
                    ariaLabel="Client style"
                    description="Switch between standard panels, Obsidian focus surfaces, or Retro Terminal layout."
                    value={activeStyle}
                    options={[
                        { value: 'regular', label: 'Regular' },
                        { value: 'obsidian', label: 'Obsidian' },
                        { value: 'retro', label: 'Retro' },
                    ]}
                    onChange={handleStyleChange}
                />

                {isRetroMode ? (
                    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-modal)' }}>
                        <div className="retro-palette-setting">
                            <label htmlFor="retro-color-palette">Retro Color Palette</label>
                            <select
                                id="retro-color-palette"
                                className="setting-input"
                                value={retroColorPalette}
                                onChange={event => setRetroColorPalette(event.target.value as RetroColorPalette)}
                            >
                                <option value="black">Classic Black</option>
                                <option value="parchment">MUME Parchment</option>
                                <option value="slate">Deep Slate</option>
                            </select>
                            <div className="retro-palette-preview" aria-hidden="true">
                                <span className="retro-palette-swatch" />
                                <span>Ellessar</span>
                                <span style={{ color: '#ff5555' }}>HP: Healthy</span>
                                <span style={{ color: '#aa55ff' }}>MN: Full</span>
                                <span style={{ color: 'var(--ansi-bright-green)' }}>MV: Fresh</span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <SegmentedControl<'dark' | 'light'>
                        label="Theme"
                        ariaLabel="Theme"
                        description="Switch between dark mode and the warm parchment light theme."
                        value={theme}
                        options={[
                            { value: 'dark', label: 'Dark' },
                            { value: 'light', label: 'Light' },
                        ]}
                        onChange={setTheme}
                    />
                )}
            </SettingsCard>

            <SettingsCard title="Typography & Layout" subtitle="Adjust font readability and viewport layout.">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <label className="setting-label" style={{ color: 'var(--text-primary)', fontWeight: 'bold', margin: 0 }}>Main Font Family</label>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Choose your preferred monospaced typeface.</div>
                    </div>
                    <select
                        className="setting-input"
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        style={{ width: 'auto', minWidth: '150px', fontFamily, fontSize: '0.9rem' }}
                    >
                        <option value={'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace'}>Terminal (Default)</option>
                        <option value="'Iosevka', monospace">Iosevka</option>
                        <option value="'Input Mono', monospace">Input Mono</option>
                        <option value="'Input Mono Condensed', monospace">Input Mono Condensed</option>
                        <option value="'Input Mono Compressed', monospace">Input Mono Compressed</option>
                        <option value="'Menlo', monospace">Menlo</option>
                        <option value="'Space Mono', monospace">Space Mono</option>
                        <option value="'Fira Code', monospace">Fira Code</option>
                        <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                        <option value="'Roboto Mono', monospace">Roboto Mono</option>
                        <option value="'Inconsolata', monospace">Inconsolata</option>
                        <option value="'Source Code Pro', monospace">Source Code Pro</option>
                        <option value="'Ubuntu Mono', monospace">Ubuntu Mono</option>
                        <option value="'Courier Prime', monospace">Courier Prime</option>
                        <option value="'IBM Plex Mono', monospace">IBM Plex Mono</option>
                        <option value="'Anonymous Pro', monospace">Anonymous Pro</option>
                        <option value="Georgia, 'Times New Roman', serif">Georgia (MUME 2.0)</option>
                        <option value="'Aniron', serif">Aniron (Elven)</option>
                        <option value="'Google Sans', sans-serif">Google Sans</option>
                        <option value="'Roboto', sans-serif">Roboto</option>
                        <option value="sans-serif">Sans Serif</option>
                    </select>
                </div>

                <FontSizeSetting
                    logFontSize={logFontSize}
                    logFontSizePx={logFontSizePx}
                    setLogFontSize={setLogFontSize}
                    inline
                />

                <SegmentedControl<UiMode>
                    label="Adjust View"
                    ariaLabel="Adjust view"
                    description="Choose automatic, desktop, portrait, or landscape layout."
                    value={uiMode}
                    options={[
                        { value: 'auto', label: 'Auto' },
                        { value: 'desktop', label: 'Desktop' },
                        { value: 'portrait', label: 'Portrait' },
                        { value: 'landscape', label: 'Landscape' },
                    ]}
                    onChange={setUiMode}
                />

                <ToggleRow
                    label="Character Status Bar"
                    description="Show OB/PB/DB/Armor and Stance/Mood/Cast/Alert controls above the command bar."
                    value={showCharacterStatus}
                    onToggle={() => setShowCharacterStatus(!showCharacterStatus)}
                />
            </SettingsCard>

            <SettingsCard title="Visual Effects" subtitle="Master toggles for atmosphere and smooth performance.">
                <ToggleRow
                    first
                    label="Immersion Mode"
                    description="Enable lighting, fog, embers, and scene backgrounds."
                    value={isImmersionMode}
                    onToggle={() => setIsImmersionMode(!isImmersionMode)}
                />
                <ToggleRow
                    label="Performance Mode"
                    description="Disable heavy animations, shadows, transitions, and weather for smoother performance."
                    value={isPerformanceMode}
                    onToggle={() => setIsPerformanceMode(!isPerformanceMode)}
                />
            </SettingsCard>

            {isImmersionMode && (
                <SettingsAccordion
                    id="immersion-fine-tuning"
                    title="Immersion & Atmosphere"
                    subtitle="Lighting, weather, embers, and zone background art."
                    forceOpen={expandedSection === 'immersion-fine-tuning'}
                >
                    <ImmersionFineTuning />
                </SettingsAccordion>
            )}

            <SettingsAccordion
                id="mobile-layout"
                title="Mobile & Touch Layout"
                subtitle="Command deck, readability mode, and one-handed controls."
                forceOpen={expandedSection === 'mobile-layout'}
            >
                <div style={{ paddingTop: '12px' }}>
                    <ToggleRow
                        first
                        label="Mobile Terminal Deck"
                        description="Use command tiles and swipe gestures on mobile with any visual style."
                        value={mobileDeck}
                        onToggle={() => setMobileDeck(!mobileDeck)}
                    />
                    <ToggleRow
                        label="Mobile Pro Mode"
                        description="Use the full command and target panels on mobile. Turn this off to return to the simpler readability layout."
                        value={!isReadabilityMode}
                        onToggle={() => setIsReadabilityMode(!isReadabilityMode)}
                    />
                    <ToggleRow
                        label="One-Handed Mode"
                        description="Show portrait mobile command choices in one vertical list, with swipe direction hints."
                        value={oneHandedMode}
                        onToggle={() => setOneHandedMode(!oneHandedMode)}
                    />
                    <ToggleRow
                        label="Slim Mode (Experimental)"
                        description="Flatten mobile D-pad and command deck into compact strips with auto-lifting, mirrored hold menus."
                        value={mobileSlimMode}
                        onToggle={() => setMobileSlimMode(!mobileSlimMode)}
                    />
                </div>
            </SettingsAccordion>

            {isRetroMode && (
                <SettingsAccordion
                    id="retro-chrome"
                    title="Retro Chrome & Layout"
                    subtitle="Terminal borders, underlines, and room header styling."
                    forceOpen={expandedSection === 'retro-chrome'}
                >
                    <div style={{ paddingTop: '12px' }}>
                        <ToggleRow first label="Bubble Containers" description="Show bordered panels around character info, equipment, inventory, and related views." value={retroPanelContainers} onToggle={() => setRetroPanelContainers(!retroPanelContainers)} />
                        <ToggleRow label="Dotted Button Underlines" description="Show dotted underlines beneath inline entity buttons in the game log." value={retroDottedUnderlines} onToggle={() => setRetroDottedUnderlines(!retroDottedUnderlines)} />
                        <ToggleRow label="Large Room Names" description="Increase room title size in the game log." value={retroLargeRoomNames} onToggle={() => setRetroLargeRoomNames(!retroLargeRoomNames)} />
                        <ToggleRow label="Large Inline Objects & Details" description="Increase the size of inline objects, entities, exits, combat verbs, prompt vitals, and communication text." value={retroLargeInlineElements} onToggle={() => setRetroLargeInlineElements(!retroLargeInlineElements)} />
                        <ToggleRow label="Sticky Room Name & Description" description="Keep the current room heading and description at the top once they scroll out of view." value={retroStickyRoomName} onToggle={() => setRetroStickyRoomName(!retroStickyRoomName)} />
                    </div>
                </SettingsAccordion>
            )}
        </>
    );
};
