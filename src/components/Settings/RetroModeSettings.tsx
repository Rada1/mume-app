/**
 * @file RetroModeSettings.tsx
 * @description Optional presentation settings for Retro Terminal Mode.
 */

import React from 'react';
import { useSettingsStore, type RetroColorPalette } from '../../stores/useSettingsStore';
import { ToggleRow } from './SettingHelpers';

// --- Retro Presentation Options ---
export const RetroModeSettings: React.FC = () => {
    const palette = useSettingsStore(state => state.retroColorPalette);
    const setPalette = useSettingsStore(state => state.setRetroColorPalette);
    const enhancedPrompt = useSettingsStore(state => state.retroUseEnhancedPrompt);
    const setEnhancedPrompt = useSettingsStore(state => state.setRetroUseEnhancedPrompt);
    const keepLatestPrompt = useSettingsStore(state => state.retroKeepOnlyLatestPrompt);
    const setKeepLatestPrompt = useSettingsStore(state => state.setRetroKeepOnlyLatestPrompt);
    const compactRoomDetails = useSettingsStore(state => state.retroCompactRoomDetails);
    const setCompactRoomDetails = useSettingsStore(state => state.setRetroCompactRoomDetails);
    const compactCombatDetails = useSettingsStore(state => state.retroCompactCombatMessages);
    const setCompactCombatDetails = useSettingsStore(state => state.setRetroCompactCombatMessages);
    const stickyRoomName = useSettingsStore(state => state.retroStickyRoomName);
    const setStickyRoomName = useSettingsStore(state => state.setRetroStickyRoomName);
    const largeRoomNames = useSettingsStore(state => state.retroLargeRoomNames);
    const setLargeRoomNames = useSettingsStore(state => state.setRetroLargeRoomNames);
    const panelContainers = useSettingsStore(state => state.retroPanelContainers);
    const setPanelContainers = useSettingsStore(state => state.setRetroPanelContainers);
    const dottedUnderlines = useSettingsStore(state => state.retroInlineButtonDottedUnderlines);
    const setDottedUnderlines = useSettingsStore(state => state.setRetroInlineButtonDottedUnderlines);
    const showResourceGains = useSettingsStore(state => state.retroShowResourceGains);
    const setShowResourceGains = useSettingsStore(state => state.setRetroShowResourceGains);
    const equipmentColors = useSettingsStore(state => state.retroEquipmentColors);
    const setEquipmentColors = useSettingsStore(state => state.setRetroEquipmentColors);
    const vanillaColors = useSettingsStore(state => state.retroVanillaEntityColors);
    const setVanillaColors = useSettingsStore(state => state.setRetroVanillaEntityColors);
    const matchCombatEntityColor = useSettingsStore(state => state.retroMatchCombatEntityColor);
    const setMatchCombatEntityColor = useSettingsStore(state => state.setRetroMatchCombatEntityColor);
    const mobileTerminalDeck = useSettingsStore(state => state.retroMobileTerminalDeck);
    const setMobileTerminalDeck = useSettingsStore(state => state.setRetroMobileTerminalDeck);
    const showCharacterStatus = useSettingsStore(state => state.retroShowCharacterStatus);
    const setShowCharacterStatus = useSettingsStore(state => state.setRetroShowCharacterStatus);

    return (
        <section className="retro-settings-options" aria-label="Retro Mode options" style={{ margin: '12px 0 4px 14px', padding: '10px 12px', borderLeft: '2px solid var(--accent)', background: 'rgba(10, 13, 21, 0.35)' }}>
            <div style={{ color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px' }}>
                Retro Mode Options
            </div>
            <div className="retro-palette-setting">
                <label htmlFor="retro-color-palette">Color Palette</label>
                <select id="retro-color-palette" className="setting-input" value={palette}
                    onChange={event => setPalette(event.target.value as RetroColorPalette)}>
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
            <ToggleRow label="Enhanced Game Prompt" description="Use the client prompt with vitals and combat status." value={enhancedPrompt} onToggle={() => setEnhancedPrompt(!enhancedPrompt)} first />
            <ToggleRow label="Keep Only Latest Prompt" description="Keep older prompts out of log history." value={keepLatestPrompt} onToggle={() => setKeepLatestPrompt(!keepLatestPrompt)} />
            <ToggleRow label="Compact Room Details" description="Shorten room descriptions and occupant listings; expand a room from its title." value={compactRoomDetails} onToggle={() => setCompactRoomDetails(!compactRoomDetails)} />
            <ToggleRow label="Compact Combat Messages" description="Hide body-part and damage detail tails on combat hits." value={compactCombatDetails} onToggle={() => setCompactCombatDetails(!compactCombatDetails)} />
            <ToggleRow label="Sticky Room Name & Description" description="Keep the current room heading and description at the top once they scroll out of view." value={stickyRoomName} onToggle={() => setStickyRoomName(!stickyRoomName)} />
            <ToggleRow label="Large Room Names" description="Increase room title size in the game log." value={largeRoomNames} onToggle={() => setLargeRoomNames(!largeRoomNames)} />
            <ToggleRow label="Bubble Containers" description="Show bordered panels around character info, equipment, inventory, and related views." value={panelContainers} onToggle={() => setPanelContainers(!panelContainers)} />
            <ToggleRow label="Dotted Button Underlines" description="Show dotted underlines beneath inline entity buttons in the game log." value={dottedUnderlines} onToggle={() => setDottedUnderlines(!dottedUnderlines)} />
            <ToggleRow label="Inline XP / TP Gains" description="Show XP and TP gains at the end of log lines." value={showResourceGains} onToggle={() => setShowResourceGains(!showResourceGains)} />
            <ToggleRow label="Equipment Colors" description="Color gear names, item tiers, and condition labels in panels and the log." value={equipmentColors} onToggle={() => setEquipmentColors(!equipmentColors)} />
            <ToggleRow label="Vanilla Colors" description="Use white for NPCs, objects, allies, and neutrals; enemies stay red." value={vanillaColors} onToggle={() => setVanillaColors(!vanillaColors)} />
            <ToggleRow label="Match Combat Entity Colors" description="Color entities inside your outgoing and incoming combat lines to match the combat color instead of button colors." value={matchCombatEntityColor} onToggle={() => setMatchCombatEntityColor(!matchCombatEntityColor)} />
            <ToggleRow label="Mobile Terminal Deck" description="Use the 12-tile retro text grid with live 8-way swipe compass and zero-log-overlap two-way deck on mobile." value={mobileTerminalDeck} onToggle={() => setMobileTerminalDeck(!mobileTerminalDeck)} />
            <ToggleRow label="Character Status Bar" description="Show OB/PB/DB/Armor and Stance/Mood/Cast/Alert controls above the command bar." value={showCharacterStatus} onToggle={() => setShowCharacterStatus(!showCharacterStatus)} />
        </section>
    );
};
