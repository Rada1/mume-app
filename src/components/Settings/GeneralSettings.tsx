/**
 * @file GeneralSettings.tsx
 * @description General settings panel composed of account/login, gameplay & device toggles, labs, and version info.
 */

import React from 'react';
import { ConnectionDetails } from './ConnectionDetails';
import { ExperimentalSettings } from './ExperimentalSettings';
import { SettingsAccordion, SettingsCard, ToggleRow } from './SettingHelpers';
import { FullscreenSetting } from './FullscreenSetting';
import { AliasSyncControl } from '../Controls/AliasSyncControl';
import { useSettingsStore } from '../../stores/useSettingsStore';
import ClientVersionInfo from './ClientVersionInfo';

// --- Props ---

interface GeneralSettingsProps {
    connectionUrl: string;
    setConnectionUrl: (val: string) => void;
    status: string;
    connect: () => void;
    autoConnect: boolean;
    setAutoConnect: (val: boolean) => void;
    loginName: string;
    setLoginName: (val: string) => void;
    loginPassword: string;
    setLoginPassword: (val: string) => void;
    expandedSection?: string | null;
}

// --- Component ---

const GeneralSettings: React.FC<GeneralSettingsProps> = (props) => {
    const autoLootValuables = useSettingsStore(state => state.autoLootValuables);
    const setAutoLootValuables = useSettingsStore(state => state.setAutoLootValuables);
    const showCommandSuggestions = useSettingsStore(state => state.showCommandSuggestions);
    const setShowCommandSuggestions = useSettingsStore(state => state.setShowCommandSuggestions);
    const keepScreenAwake = useSettingsStore(state => state.keepScreenAwake);
    const setKeepScreenAwake = useSettingsStore(state => state.setKeepScreenAwake);
    const screenWakeLockStatus = useSettingsStore(state => state.screenWakeLockStatus);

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
            <ConnectionDetails
                connectionUrl={props.connectionUrl}
                setConnectionUrl={props.setConnectionUrl}
                status={props.status}
                connect={props.connect}
                autoConnect={props.autoConnect}
                setAutoConnect={props.setAutoConnect}
                loginName={props.loginName}
                setLoginName={props.setLoginName}
                loginPassword={props.loginPassword}
                setLoginPassword={props.setLoginPassword}
                expandedSection={props.expandedSection}
            />

            <SettingsCard
                title="Gameplay & Device"
                subtitle="Everyday automation, typing assistance, and display behavior."
            >
                <ToggleRow
                    first
                    label="Automatically loot valuables"
                    description="After combat ends, examine room corpses and transfer valuable metals, mail, and treasure to your mount. A mount must be present."
                    value={autoLootValuables}
                    onToggle={() => setAutoLootValuables(!autoLootValuables)}
                />
                <ToggleRow
                    label="Command Suggestions"
                    description="Show command, spell, and target suggestions while typing in the command bar."
                    value={showCommandSuggestions}
                    onToggle={() => setShowCommandSuggestions(!showCommandSuggestions)}
                />
                {showCommandSuggestions && <AliasSyncControl />}
                <FullscreenSetting />
                <ToggleRow
                    label="Keep Screen Awake"
                    description={screenWakeLockDescription}
                    value={keepScreenAwake}
                    onToggle={() => setKeepScreenAwake(!keepScreenAwake)}
                />
            </SettingsCard>

            <SettingsAccordion
                id="integrations-labs"
                title="Integrations & Labs"
                subtitle="Optional integrations, experimental modes, and developer diagnostics."
                badge="LAB"
                forceOpen={props.expandedSection === 'integrations-labs'}
            >
                <ExperimentalSettings />
            </SettingsAccordion>

            <ClientVersionInfo />
        </>
    );
};

export default GeneralSettings;
