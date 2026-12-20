/**
 * @file SettingsModal.tsx
 * @description Tabbed settings modal with global search, progressive disclosure, and reorganized categories.
 */

import React, { useState } from 'react';
import { X, Music, Cog, SlidersHorizontal, HelpCircle, Map, Film, Palette, ScrollText } from 'lucide-react';
import { useGame, useUI } from '../../context/GameContext';
import type { SettingsTabId } from '../../types/settingsNav';
import GeneralSettings from '../Settings/GeneralSettings';
import { AppearanceSettings } from '../Settings/AppearanceSettings';
import { GameLogSettings } from '../Settings/GameLogSettings';
import { ControlsSettings } from '../Settings/ControlsSettings';
import DataManagement from '../Settings/DataManagement';
import SoundSettings from '../Settings/SoundSettings';
import MapSettings from '../Settings/MapSettings';
import HelpGuides from '../Settings/HelpGuides';
import ReplaySettings from '../Settings/ReplaySettings';
import { SpectateSettings } from '../Settings/SpectateSettings';
import { SettingsAccordion, SettingsCard, ToggleRow } from '../Settings/SettingHelpers';
import { SettingsSearchBar } from '../Settings/SettingsSearchBar';
import type { SettingsSearchEntry } from '../Settings/settingsSearchIndex';
import { SoundTrigger } from '../../types';
import './RetroSettings.css';
import '../Settings/SettingsModal.css';

// --- Interface ---

interface SettingsModalProps {
    connectionUrl: string;
    setConnectionUrl: (val: string) => void;
    exportSettings: () => void;
    importSettings: (e: React.ChangeEvent<HTMLInputElement>) => void;
    isLoading: boolean;
    newSoundPattern: string;
    setNewSoundPattern: (val: string) => void;
    newSoundRegex: boolean;
    setNewSoundRegex: (val: boolean) => void;
    handleSoundUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    soundTriggers: SoundTrigger[];
    setSoundTriggers: React.Dispatch<React.SetStateAction<SoundTrigger[]>>;
    resetButtons: () => void;
    connect: () => void;
    loginName: string;
    setLoginName: (val: string) => void;
    loginPassword: string;
    setLoginPassword: (val: string) => void;
    autoConnect: boolean;
    setAutoConnect: (val: boolean) => void;
    isImmersionMode: boolean;
    setIsImmersionMode: (val: boolean) => void;
    fontFamily: string;
    setFontFamily: (val: string) => void;
    autoSaveSessions?: boolean;
    setAutoSaveSessions?: (val: boolean) => void;
    isPerformanceMode: boolean;
    setIsPerformanceMode: (val: boolean) => void;
    isEditMode: boolean;
    setIsEditMode: (val: boolean) => void;
    isGridEnabled: boolean;
    setIsGridEnabled: (val: boolean) => void;
    createButton: () => void;
    setIsSetManagerOpen: (val: boolean) => void;
}

const MODAL_TABS: ReadonlyArray<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'general', label: 'General', icon: Cog },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'log', label: 'Game Log & Colors', icon: ScrollText },
    { id: 'sound', label: 'Sound', icon: Music },
    { id: 'controls', label: 'Controls', icon: SlidersHorizontal },
    { id: 'map', label: 'Map', icon: Map },
    { id: 'replays', label: 'Replays', icon: Film },
    { id: 'help', label: 'Help', icon: HelpCircle },
];

// --- Component ---

const SettingsModal: React.FC<SettingsModalProps> = ({
    connectionUrl, setConnectionUrl,
    exportSettings, importSettings, isLoading,
    newSoundPattern, setNewSoundPattern, newSoundRegex, setNewSoundRegex, handleSoundUpload, soundTriggers, setSoundTriggers,
    resetButtons, connect, loginName, setLoginName, loginPassword, setLoginPassword,
    autoConnect, setAutoConnect,
    isImmersionMode, setIsImmersionMode,
    fontFamily, setFontFamily,
    autoSaveSessions, setAutoSaveSessions,
    isPerformanceMode, setIsPerformanceMode,
    isEditMode, setIsEditMode, isGridEnabled, setIsGridEnabled, createButton,
    setIsSetManagerOpen,
}) => {
    const {
        isSoundEnabled, setIsSoundEnabled,
        actions, setActions,
        status,
        viewport,
        btn,
    } = useGame();

    const { setIsSettingsOpen, settingsTab, setSettingsTab, controlsSubTab, setControlsSubTab } = useUI();
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedSection, setExpandedSection] = useState<string | null>(null);

    const handleTabClick = (tab: SettingsTabId) => {
        setSettingsTab(tab);
        setExpandedSection(null);
    };

    const handleSearchSelect = (entry: SettingsSearchEntry) => {
        setSearchQuery('');
        setSettingsTab(entry.tab);
        if (entry.controlsSubTab) setControlsSubTab(entry.controlsSubTab);
        setExpandedSection(entry.sectionId ?? null);
    };

    return (
        <div
            className="modal-overlay no-darken"
            onClick={(e) => {
                if (e.target === e.currentTarget) setIsSettingsOpen(false);
            }}
        >
            <div className={`modal settings ${settingsTab === 'help' ? 'large' : ''}`} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <div className="modal-title">Settings</div>
                    <button
                        type="button"
                        aria-label="Close settings"
                        onClick={() => setIsSettingsOpen(false)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer' }}
                    >
                        <X size={24} />
                    </button>
                </div>

                <SettingsSearchBar
                    query={searchQuery}
                    onQueryChange={setSearchQuery}
                    onSelectResult={handleSearchSelect}
                />

                <div className="modal-tabs">
                    {MODAL_TABS.map(({ id, label, icon: Icon }) => (
                        <div
                            key={id}
                            className={`modal-tab ${settingsTab === id ? 'active' : ''}`}
                            onClick={() => handleTabClick(id)}
                        >
                            <Icon size={16} /> <span>{label}</span>
                        </div>
                    ))}
                </div>

                <div className="modal-body settings-modal">
                    {settingsTab === 'general' && (
                        <>
                            <GeneralSettings
                                connectionUrl={connectionUrl}
                                setConnectionUrl={setConnectionUrl}
                                status={status}
                                connect={connect}
                                autoConnect={autoConnect}
                                setAutoConnect={setAutoConnect}
                                loginName={loginName}
                                setLoginName={setLoginName}
                                loginPassword={loginPassword}
                                setLoginPassword={setLoginPassword}
                                expandedSection={expandedSection}
                            />
                            <DataManagement
                                exportSettings={exportSettings}
                                importSettings={importSettings}
                                isLoading={isLoading}
                                resetButtons={resetButtons}
                            />
                        </>
                    )}

                    {settingsTab === 'appearance' && (
                        <AppearanceSettings
                            fontFamily={fontFamily}
                            setFontFamily={setFontFamily}
                            logFontSize={viewport.logFontSize}
                            logFontSizePx={viewport.logFontSizePx}
                            setLogFontSize={viewport.setLogFontSize}
                            isImmersionMode={isImmersionMode}
                            setIsImmersionMode={setIsImmersionMode}
                            isPerformanceMode={isPerformanceMode}
                            setIsPerformanceMode={setIsPerformanceMode}
                            expandedSection={expandedSection}
                        />
                    )}

                    {settingsTab === 'log' && (
                        <GameLogSettings expandedSection={expandedSection} />
                    )}

                    {settingsTab === 'sound' && (
                        <SoundSettings
                            isSoundEnabled={isSoundEnabled}
                            setIsSoundEnabled={setIsSoundEnabled}
                            soundTriggers={soundTriggers}
                            setSoundTriggers={setSoundTriggers}
                            newSoundPattern={newSoundPattern}
                            setNewSoundPattern={setNewSoundPattern}
                            newSoundRegex={newSoundRegex}
                            setNewSoundRegex={setNewSoundRegex}
                            handleSoundUpload={handleSoundUpload}
                        />
                    )}

                    {settingsTab === 'controls' && (
                        <ControlsSettings
                            activeSubTab={controlsSubTab}
                            onSubTabChange={setControlsSubTab}
                            actions={actions}
                            setActions={setActions}
                            isEditMode={isEditMode}
                            setIsEditMode={setIsEditMode}
                            isGridEnabled={isGridEnabled}
                            setIsGridEnabled={setIsGridEnabled}
                            createButton={createButton}
                            setIsSetManagerOpen={setIsSetManagerOpen}
                            activeSet={btn.activeSet}
                            availableSets={btn.availableSets}
                            setActiveSet={btn.setActiveSet}
                        />
                    )}

                    {settingsTab === 'map' && (
                        <MapSettings expandedSection={expandedSection} />
                    )}

                    {settingsTab === 'replays' && (
                        <>
                            <SettingsCard title="Recording" subtitle="Save sessions locally so you can watch or export them later.">
                                <ToggleRow
                                    first
                                    label="Auto-Save Sessions"
                                    description="Automatically start recording on login and save to archive on logoff."
                                    value={autoSaveSessions ?? false}
                                    onToggle={() => (setAutoSaveSessions ?? (() => {}))(!(autoSaveSessions ?? false))}
                                />
                            </SettingsCard>
                            <ReplaySettings />
                            <div style={{ marginTop: '16px' }}>
                                <SettingsAccordion
                                    id="spectate-controls"
                                    title="Spectate Tell Controls"
                                    subtitle="Let tells or whispers manage your spectate queue."
                                    forceOpen={expandedSection === 'spectate-controls'}
                                >
                                    <div style={{ paddingTop: '12px' }}>
                                        <SpectateSettings />
                                    </div>
                                </SettingsAccordion>
                            </div>
                        </>
                    )}

                    {settingsTab === 'help' && (
                        <HelpGuides />
                    )}
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
