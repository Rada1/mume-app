/**
 * @file ControlsSettings.tsx
 * @description Sub-tabbed Controls panel consolidating Macros & Hotkeys, Text Triggers, HUD Buttons, and Inline Entity Menus.
 */

import React from 'react';
import type { ControlsSubTabId } from '../../types/settingsNav';
import type { GameAction } from '../../types';
import { ClientMacroSettings } from './ClientMacroSettings';
import ActionSettings from './ActionSettings';
import { HudButtonSettings } from './HudButtonSettings';
import { InlineEntityMenuSettings } from './InlineEntityMenuSettings';

// --- Constants ---

const CONTROLS_TABS: ReadonlyArray<{ id: ControlsSubTabId; label: string }> = [
    { id: 'macros', label: 'Macros & Hotkeys' },
    { id: 'triggers', label: 'Text Triggers' },
    { id: 'buttons', label: 'HUD Buttons' },
    { id: 'traits', label: 'Inline Entity Menus' },
];

// --- Props ---

interface ControlsSettingsProps {
    activeSubTab: ControlsSubTabId;
    onSubTabChange: (tab: ControlsSubTabId) => void;
    actions: GameAction[];
    setActions: React.Dispatch<React.SetStateAction<GameAction[]>>;
    isEditMode: boolean;
    setIsEditMode: (val: boolean) => void;
    isGridEnabled: boolean;
    setIsGridEnabled: (val: boolean) => void;
    createButton: () => void;
    setIsSetManagerOpen: (val: boolean) => void;
    activeSet: string;
    availableSets: string[];
    setActiveSet: (set: string) => void;
}

// --- Component ---

export const ControlsSettings: React.FC<ControlsSettingsProps> = ({
    activeSubTab,
    onSubTabChange,
    actions,
    setActions,
    isEditMode,
    setIsEditMode,
    isGridEnabled,
    setIsGridEnabled,
    createButton,
    setIsSetManagerOpen,
    activeSet,
    availableSets,
    setActiveSet,
}) => (
    <div>
        <div className="controls-settings-tabs" role="tablist" aria-label="Controls sections">
            {CONTROLS_TABS.map(tab => (
                <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`controls-tab-${tab.id}`}
                    aria-controls={`controls-panel-${tab.id}`}
                    aria-selected={activeSubTab === tab.id}
                    onClick={() => onSubTabChange(tab.id)}
                >
                    {tab.label}
                </button>
            ))}
        </div>

        <div id={`controls-panel-${activeSubTab}`} role="tabpanel" aria-labelledby={`controls-tab-${activeSubTab}`}>
            {activeSubTab === 'macros' && <ClientMacroSettings />}
            {activeSubTab === 'triggers' && <ActionSettings actions={actions} setActions={setActions} />}
            {activeSubTab === 'buttons' && (
                <HudButtonSettings
                    isEditMode={isEditMode}
                    setIsEditMode={setIsEditMode}
                    isGridEnabled={isGridEnabled}
                    setIsGridEnabled={setIsGridEnabled}
                    createButton={createButton}
                    setIsSetManagerOpen={setIsSetManagerOpen}
                    activeSet={activeSet}
                    availableSets={availableSets}
                    setActiveSet={setActiveSet}
                />
            )}
            {activeSubTab === 'traits' && <InlineEntityMenuSettings />}
        </div>
    </div>
);
