/**
 * @file GameLogSettings.tsx
 * @description Game log readability, unified prompt controls, and collapsible message/entity color accordions.
 */

import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { SettingsAccordion, SettingsCard, ToggleRow } from './SettingHelpers';
import { MessageColorSettings } from './MessageColorSettings';
import { EntityColorSettings } from './EntityColorSettings';

// --- Props ---

interface GameLogSettingsProps {
    expandedSection?: string | null;
}

// --- Component ---

export const GameLogSettings: React.FC<GameLogSettingsProps> = ({ expandedSection }) => {
    const isRetroMode = useSettingsStore(s => s.isRetroMode);

    // Unified prompt & readability selectors (Retro uses its own stored flags when active).
    const useEnhancedPrompt = useSettingsStore(s => (s.isRetroMode ? s.retroUseEnhancedPrompt : s.useEnhancedPrompt));
    const setUseEnhancedPrompt = useSettingsStore(s => (s.isRetroMode ? s.setRetroUseEnhancedPrompt : s.setUseEnhancedPrompt));
    const keepLatestPrompt = useSettingsStore(s => (s.isRetroMode ? s.retroKeepOnlyLatestPrompt : s.keepOnlyLatestPrompt));
    const setKeepLatestPrompt = useSettingsStore(s => (s.isRetroMode ? s.setRetroKeepOnlyLatestPrompt : s.setKeepOnlyLatestPrompt));
    const compactRooms = useSettingsStore(s => (s.isRetroMode ? s.retroCompactRoomDetails : s.collapseRoomDescriptions));
    const setCompactRooms = useSettingsStore(s => (s.isRetroMode ? s.setRetroCompactRoomDetails : s.setCollapseRoomDescriptions));
    const compactCombat = useSettingsStore(s => (s.isRetroMode ? s.retroCompactCombatMessages : s.collapseCombatDetails));
    const setCompactCombat = useSettingsStore(s => (s.isRetroMode ? s.setRetroCompactCombatMessages : s.setCollapseCombatDetails));

    const exitsBeforeRoomContents = useSettingsStore(s => s.exitsBeforeRoomContents);
    const setExitsBeforeRoomContents = useSettingsStore(s => s.setExitsBeforeRoomContents);
    const isTimestampEnabled = useSettingsStore(s => s.isTimestampEnabled);
    const setIsTimestampEnabled = useSettingsStore(s => s.setIsTimestampEnabled);
    const showResourceGains = useSettingsStore(s => s.retroShowResourceGains);
    const setShowResourceGains = useSettingsStore(s => s.setRetroShowResourceGains);
    const keepLogTextOnOneLine = useSettingsStore(s => s.keepLogTextOnOneLine);
    const setKeepLogTextOnOneLine = useSettingsStore(s => s.setKeepLogTextOnOneLine);
    const matchCombatEntityColor = useSettingsStore(s => s.retroMatchCombatEntityColor);
    const setMatchCombatEntityColor = useSettingsStore(s => s.setRetroMatchCombatEntityColor);

    return (
        <>
            <SettingsCard title="Prompt" subtitle="Control how the game prompt appears in the log.">
                <ToggleRow
                    first
                    label="Enhanced Game Prompt"
                    description="Show the client’s vitals and combat layout. Turn this off to see the game’s original prompt."
                    value={useEnhancedPrompt}
                    onToggle={() => setUseEnhancedPrompt(!useEnhancedPrompt)}
                />
                <ToggleRow
                    label="Keep Only Latest Prompt"
                    description="Hide older game prompts from scrollback so only the single most recent prompt appears at the bottom."
                    value={keepLatestPrompt}
                    onToggle={() => setKeepLatestPrompt(!keepLatestPrompt)}
                />
            </SettingsCard>

            <SettingsCard title="Room & Combat Readability" subtitle="Adjust how rooms, combat lines, and timestamps are displayed.">
                <ToggleRow
                    first
                    label="Compact Room Details"
                    description="Show shorter room descriptions and listings. Use the room title chevron to toggle full details."
                    value={compactRooms}
                    onToggle={() => setCompactRooms(!compactRooms)}
                />
                <ToggleRow
                    label="Show Exits Before Room Contents"
                    description="Place exits after the room description, ahead of creatures and objects."
                    value={exitsBeforeRoomContents}
                    onToggle={() => setExitsBeforeRoomContents(!exitsBeforeRoomContents)}
                />
                <ToggleRow
                    label="Compact Combat Details"
                    description="Hide body-part and damage-flavor tails on combat hits."
                    value={compactCombat}
                    onToggle={() => setCompactCombat(!compactCombat)}
                />
                <ToggleRow
                    label="Show Timestamps"
                    description="Show the time beside messages in the game log."
                    value={isTimestampEnabled}
                    onToggle={() => setIsTimestampEnabled(!isTimestampEnabled)}
                />
                <ToggleRow
                    label="Inline XP / TP Gains"
                    description="Show XP and TP gains at the end of log lines."
                    value={showResourceGains}
                    onToggle={() => setShowResourceGains(!showResourceGains)}
                />
                <ToggleRow
                    label="Keep Log Text on One Line"
                    description="Let long lines extend horizontally instead of wrapping. Swipe or scroll sideways to read the rest."
                    value={keepLogTextOnOneLine}
                    onToggle={() => setKeepLogTextOnOneLine(!keepLogTextOnOneLine)}
                />
            </SettingsCard>

            <SettingsAccordion
                id="message-colors"
                title="Combat & Message Colors"
                subtitle="Log opacity, combat emphasis, and per-channel colors."
                forceOpen={expandedSection === 'message-colors'}
            >
                <div style={{ paddingTop: '12px' }}>
                    <MessageColorSettings />
                    {isRetroMode && (
                        <ToggleRow
                            label="Match Combat Entity Colors"
                            description="Color entities in your and your groupmates' combat lines to match the combat color instead of button colors."
                            value={matchCombatEntityColor}
                            onToggle={() => setMatchCombatEntityColor(!matchCombatEntityColor)}
                        />
                    )}
                </div>
            </SettingsAccordion>

            <SettingsAccordion
                id="entity-colors"
                title="Entity & Room Colors"
                subtitle="Colors, bold, and italic styles for players, NPCs, objects, exits, and room names."
                forceOpen={expandedSection === 'entity-colors'}
            >
                <EntityColorSettings />
            </SettingsAccordion>
        </>
    );
};
