/**
 * @file AppearanceSettings.tsx
 * @description Component managing MUD visual appearance settings (Theme, Fonts, Immersion, Performance).
 */

import React from 'react';
import FontSizeSetting from './FontSizeSetting';
import { SettingSlider, ToggleRow } from './SettingHelpers';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AliasSyncControl } from '../Controls/AliasSyncControl';
import { FullscreenSetting } from './FullscreenSetting';
import ImmersionBackgroundSettings from './ImmersionBackgroundSettings';
import { MessageColorSettings } from './MessageColorSettings';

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
}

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
}) => {
    const uiMode = useSettingsStore(s => s.uiMode);
    const setUiMode = useSettingsStore(s => s.setUiMode);
    const showCharacterStatus = useSettingsStore(state => state.retroShowCharacterStatus);
    const setShowCharacterStatus = useSettingsStore(state => state.setRetroShowCharacterStatus);
    const mobileDeck = useSettingsStore(s => s.retroMobileTerminalDeck);
    const setMobileDeck = useSettingsStore(s => s.setRetroMobileTerminalDeck);
    const isObsidianMode = useSettingsStore(s => s.isObsidianMode);
    const setIsObsidianMode = useSettingsStore(s => s.setIsObsidianMode);
    const keepScreenAwake = useSettingsStore(s => s.keepScreenAwake);
    const setKeepScreenAwake = useSettingsStore(s => s.setKeepScreenAwake);
    const isEdgeLightingEnabled = useSettingsStore(s => s.isEdgeLightingEnabled);
    const setIsEdgeLightingEnabled = useSettingsStore(s => s.setIsEdgeLightingEnabled);
    const screenWakeLockStatus = useSettingsStore(s => s.screenWakeLockStatus);
    const isImmersionTextAnimationsEnabled = useSettingsStore(s => s.isImmersionTextAnimationsEnabled);
    const setIsImmersionTextAnimationsEnabled = useSettingsStore(s => s.setIsImmersionTextAnimationsEnabled);
    const isImmersionWeatherEffectsEnabled = useSettingsStore(s => s.isImmersionWeatherEffectsEnabled);
    const setIsImmersionWeatherEffectsEnabled = useSettingsStore(s => s.setIsImmersionWeatherEffectsEnabled);
    const isTerrainGlowEnabled = useSettingsStore(s => s.isImmersionTerrainGlowEnabled);
    const setIsTerrainGlowEnabled = useSettingsStore(s => s.setIsImmersionTerrainGlowEnabled);
    const isZoneAuraEnabled = useSettingsStore(s => s.isImmersionZoneAuraEnabled);
    const setIsZoneAuraEnabled = useSettingsStore(s => s.setIsImmersionZoneAuraEnabled);
    const isEmbersEnabled = useSettingsStore(s => s.isImmersionEmbersEnabled);
    const setIsEmbersEnabled = useSettingsStore(s => s.setIsImmersionEmbersEnabled);
    const immersionEmberCount = useSettingsStore(s => s.immersionEmberCount);
    const setImmersionEmberCount = useSettingsStore(s => s.setImmersionEmberCount);
    const zoneAuraColorStrength = useSettingsStore(s => s.immersionZoneAuraColorStrength);
    const setZoneAuraColorStrength = useSettingsStore(s => s.setImmersionZoneAuraColorStrength);
    const zoneAuraDarkness = useSettingsStore(s => s.immersionZoneAuraDarkness);
    const setZoneAuraDarkness = useSettingsStore(s => s.setImmersionZoneAuraDarkness);
    const showCommandSuggestions = useSettingsStore(s => s.showCommandSuggestions);
    const setShowCommandSuggestions = useSettingsStore(s => s.setShowCommandSuggestions);
    const isTimestampEnabled = useSettingsStore(s => s.isTimestampEnabled);
    const setIsTimestampEnabled = useSettingsStore(s => s.setIsTimestampEnabled);
    const keepOnlyLatestPrompt = useSettingsStore(s => s.keepOnlyLatestPrompt);
    const setKeepOnlyLatestPrompt = useSettingsStore(s => s.setKeepOnlyLatestPrompt);
    const useEnhancedPrompt = useSettingsStore(s => s.useEnhancedPrompt);
    const setUseEnhancedPrompt = useSettingsStore(s => s.setUseEnhancedPrompt);
    const collapseRoomDescriptions = useSettingsStore(s => s.collapseRoomDescriptions);
    const setCollapseRoomDescriptions = useSettingsStore(s => s.setCollapseRoomDescriptions);
    const exitsBeforeRoomContents = useSettingsStore(s => s.exitsBeforeRoomContents);
    const setExitsBeforeRoomContents = useSettingsStore(s => s.setExitsBeforeRoomContents);
    const collapseCombatDetails = useSettingsStore(s => s.collapseCombatDetails);
    const setCollapseCombatDetails = useSettingsStore(s => s.setCollapseCombatDetails);
    const isRetroMode = useSettingsStore(s => s.isRetroMode);

    const screenWakeLockDescription = screenWakeLockStatus === 'insecure-context'
        ? 'Chrome supports this, but the app must be opened over HTTPS (localhost is also secure).'
        : screenWakeLockStatus === 'unsupported'
            ? 'Screen wake lock is unavailable in this browser or platform.'
        : screenWakeLockStatus === 'unavailable'
            ? 'The device could not keep the screen awake. Check battery saver settings.'
            : screenWakeLockStatus === 'paused'
                ? 'Paused while the app is hidden; it will resume when you return.'
                : keepScreenAwake
                    ? 'The screen stays awake while the app is visible. Uses more battery.'
                    : 'Prevent the screen from dimming while MUME is open.';

    return (
        <>
            <MessageColorSettings />
            <div className="setting-group" style={{ border: '1px solid var(--border-modal)', background: 'var(--bg-panel)', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                        <label className="setting-label" style={{ color: 'var(--accent)', fontWeight: 'bold', margin: 0 }}>Adjust View</label>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Choose automatic, desktop, portrait, or landscape layout.</div>
                    </div>
                    <div role="group" aria-label="Adjust view" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                        {(['auto', 'desktop', 'portrait', 'landscape'] as const).map(mode => (
                            <button
                                key={mode}
                                type="button"
                                aria-pressed={uiMode === mode}
                                onClick={() => setUiMode(mode)}
                                style={{
                                    padding: '4px 10px', borderRadius: '18px', border: 'none', cursor: 'pointer',
                                    backgroundColor: uiMode === mode ? 'var(--accent)' : 'transparent',
                                    color: uiMode === mode ? '#000' : 'var(--text-primary)',
                                    fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'capitalize', margin: '2px'
                                }}
                            >{mode}</button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Appearance */}
            <div className="setting-group" style={{ border: '1px solid var(--border-modal)', background: 'var(--bg-panel)', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                <label className="setting-label" style={{ color: 'var(--accent)', fontWeight: 'bold', margin: 0 }}>Appearance</label>
                <FullscreenSetting />

                <ToggleRow label="Character Status Bar" description="Show OB/PB/DB/Armor and Stance/Mood/Cast/Alert controls above the command bar." value={showCharacterStatus} onToggle={() => setShowCharacterStatus(!showCharacterStatus)} />
                <ToggleRow label="Mobile Terminal Deck"
                    description="Use command tiles and swipe gestures on mobile with any visual style."
                    value={mobileDeck} onToggle={() => setMobileDeck(!mobileDeck)} />

                {/* Obsidian Focus Mode */}
                <ToggleRow
                    label="Obsidian Focus Mode"
                    description="Neutral obsidian surfaces, rounded reading stage, floating command composer, and quiet monochrome controls."
                    value={isObsidianMode}
                    onToggle={() => setIsObsidianMode(!isObsidianMode)}
                />

                {/* Immersion Mode */}
                <ToggleRow
                    label="Immersion Mode"
                    description="Enable lighting, fog, embers, and scene backgrounds."
                    value={isImmersionMode}
                    onToggle={() => setIsImmersionMode(!isImmersionMode)}
                />

                {isImmersionMode && (
                    <>
                        <ToggleRow
                            label="Edge Lighting"
                            description="Show the zone-colored glow around the client, including in Performance Mode."
                            value={isEdgeLightingEnabled}
                            onToggle={() => setIsEdgeLightingEnabled(!isEdgeLightingEnabled)}
                        />
                        <ToggleRow
                            label="Weather, Vignettes & Sky"
                            description="Show weather, corner lighting, sun and moon, stars, and twilight in immersion mode."
                            value={isImmersionWeatherEffectsEnabled}
                            onToggle={() => setIsImmersionWeatherEffectsEnabled(!isImmersionWeatherEffectsEnabled)}
                        />
                        <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-modal)' }}>
                            <label className="setting-label" style={{ color: 'var(--text-primary)', fontWeight: 'bold', margin: 0 }}>Ambient Lighting Effects</label>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Turn each background effect on or off independently.</div>
                            <ToggleRow
                                label="Terrain Glow"
                                description="Show the terrain and lighting color wave; Performance Mode uses a static gradient."
                                value={isTerrainGlowEnabled}
                                onToggle={() => setIsTerrainGlowEnabled(!isTerrainGlowEnabled)}
                            />
                            <ToggleRow
                                label="Zone Aura"
                                description="Show the zone-colored wash and darkening across the background."
                                value={isZoneAuraEnabled}
                                onToggle={() => setIsZoneAuraEnabled(!isZoneAuraEnabled)}
                            />
                            {isZoneAuraEnabled && (
                                <div style={{ margin: '4px 0 0 12px', padding: '4px 12px', borderLeft: '2px solid var(--border-modal)' }}>
                                    <SettingSlider
                                        label="Zone aura color strength"
                                        description="Raise it for deeper, more visible zone colors."
                                        value={zoneAuraColorStrength}
                                        max={0.5}
                                        onChange={setZoneAuraColorStrength}
                                    />
                                    <SettingSlider
                                        label="Background darkening"
                                        description="Raise it to make the aura’s dark wash stronger."
                                        value={zoneAuraDarkness}
                                        max={0.85}
                                        onChange={setZoneAuraDarkness}
                                    />
                                </div>
                            )}
                            <ToggleRow
                                label="Embers"
                                description="Show floating embers on desktop and mobile outside Performance Mode."
                                value={isEmbersEnabled}
                                onToggle={() => setIsEmbersEnabled(!isEmbersEnabled)}
                            />
                            {isEmbersEnabled && (
                                <SettingSlider
                                    label="Ember count"
                                    description="Set the number of floating embers."
                                    value={immersionEmberCount}
                                    max={60}
                                    step={1}
                                    displayValue={`${immersionEmberCount}`}
                                    onChange={setImmersionEmberCount}
                                />
                            )}
                        </div>
                        <ToggleRow
                            label="Immersion Text Animations"
                            description="Animate text effects in the game log, including word waves, spell blooms, and room-arrival motion."
                            value={isImmersionTextAnimationsEnabled}
                            onToggle={() => setIsImmersionTextAnimationsEnabled(!isImmersionTextAnimationsEnabled)}
                        />
                    </>
                )}

                {/* Performance Mode */}
                <ToggleRow
                    label="Performance Mode"
                    description="Disable heavy animations, shadows, transitions, and weather for smoother performance."
                    value={isPerformanceMode}
                    onToggle={() => setIsPerformanceMode(!isPerformanceMode)}
                />

                <ToggleRow
                    label="Command Suggestions"
                    description="Show command, spell, and target suggestions while typing in the command bar. On by default."
                    value={showCommandSuggestions}
                    onToggle={() => setShowCommandSuggestions(!showCommandSuggestions)}
                />
                <AliasSyncControl />

                <ToggleRow
                    label="Show Timestamps"
                    description="Show the time beside messages in the game log."
                    value={isTimestampEnabled}
                    onToggle={() => setIsTimestampEnabled(!isTimestampEnabled)}
                />

                <ToggleRow label="Show Exits Before Room Contents" description="Place exits after the room description, ahead of creatures and objects." value={exitsBeforeRoomContents} onToggle={() => setExitsBeforeRoomContents(!exitsBeforeRoomContents)} />

                {!isRetroMode && <>
                    <ToggleRow
                        label="Enhanced Game Prompt"
                        description="Show the client’s vitals and combat layout. Turn this off to see the game’s original prompt."
                        value={useEnhancedPrompt}
                        onToggle={() => setUseEnhancedPrompt(!useEnhancedPrompt)}
                    />

                    <ToggleRow
                        label="Keep Only Latest Prompt"
                        description="Hide older game prompts from scrollback so only the single most recent prompt appears at the bottom."
                        value={keepOnlyLatestPrompt}
                        onToggle={() => setKeepOnlyLatestPrompt(!keepOnlyLatestPrompt)}
                    />

                    <ToggleRow
                        label="Collapse Room Details"
                        description="Show a one-line room description and shorten occupant and object listings. Use the room title chevron to toggle full details."
                        value={collapseRoomDescriptions}
                        onToggle={() => setCollapseRoomDescriptions(!collapseRoomDescriptions)}
                    />

                    <ToggleRow label="Collapse Combat Details" description="Hide body-part and damage-flavor tails on combat hits. Toggle directly with the chevron on any combat line." value={collapseCombatDetails} onToggle={() => setCollapseCombatDetails(!collapseCombatDetails)} />
                </>}

                {/* Main Font Family */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-modal)' }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <label className="setting-label" style={{ color: 'var(--text-primary)', fontWeight: 'bold', margin: 0 }}>Main Font Family</label>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Choose your preferred monospaced typeface.</div>
                    </div>
                    <select
                        className="setting-input"
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        style={{ width: 'auto', minWidth: '150px', fontFamily: fontFamily, fontSize: '0.9rem' }}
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

                {/* Font Size */}
                <FontSizeSetting
                    logFontSize={logFontSize}
                    logFontSizePx={logFontSizePx}
                    setLogFontSize={setLogFontSize}
                    inline
                />

                {/* Keep Screen Awake */}
                <ToggleRow
                    label="Keep Screen Awake"
                    description={screenWakeLockDescription}
                    value={keepScreenAwake}
                    onToggle={() => setKeepScreenAwake(!keepScreenAwake)}
                />
            </div>
            <ImmersionBackgroundSettings isImmersionMode={isImmersionMode} />
        </>
    );
};
