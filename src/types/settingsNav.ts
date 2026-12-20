/**
 * @file settingsNav.ts
 * @description Shared navigation types for the Settings modal tabs and sub-tabs.
 */

// --- Settings Navigation Types ---

export type SettingsTabId =
    | 'general'
    | 'appearance'
    | 'log'
    | 'sound'
    | 'controls'
    | 'map'
    | 'replays'
    | 'help';

export type ControlsSubTabId = 'macros' | 'triggers' | 'buttons' | 'traits';

export type LegacySettingsTabId = SettingsTabId | 'actions' | 'buttons';
