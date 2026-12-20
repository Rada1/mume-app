/**
 * @file ExperimentalSettings.tsx
 * @description Component managing experimental client settings and Discord Activity SDK integrations.
 */

import React from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useGame } from '../../context/GameContext';
import { AlertCircle, Info, Sparkles, UserPlus } from 'lucide-react';
import { ToggleRow } from './SettingHelpers';
import { RetroModeSettings } from './RetroModeSettings';

interface ExperimentalSettingsProps {
    autoSaveSessions: boolean;
    setAutoSaveSessions: (val: boolean) => void;
}

export const ExperimentalSettings: React.FC<ExperimentalSettingsProps> = ({
    autoSaveSessions,
    setAutoSaveSessions,
}) => {
    const theme = useSettingsStore(s => s.theme);
    const isMumeTwoMode = useSettingsStore(s => s.isMumeTwoMode);
    const setIsMumeTwoMode = useSettingsStore(s => s.setIsMumeTwoMode);
    const isRetroMode = useSettingsStore(s => s.isRetroMode);
    const setIsRetroMode = useSettingsStore(s => s.setIsRetroMode);
    const setTheme = useSettingsStore(s => s.setTheme);
    const isReadabilityMode = useSettingsStore(s => s.isReadabilityMode);
    const setIsReadabilityMode = useSettingsStore(s => s.setIsReadabilityMode);
    const keepLogTextOnOneLine = useSettingsStore(s => s.keepLogTextOnOneLine);
    const setKeepLogTextOnOneLine = useSettingsStore(s => s.setKeepLogTextOnOneLine);
    const oneHandedMode = useSettingsStore(s => s.oneHandedMode);
    const setOneHandedMode = useSettingsStore(s => s.setOneHandedMode);

    // Discord Activity Settings
    const isDiscordEnabled = useSettingsStore(s => s.isDiscordEnabled ?? true);
    const setIsDiscordEnabled = useSettingsStore(s => s.setIsDiscordEnabled);
    const { discordActivity } = useGame();

    const isIframe = discordActivity?.isDiscordIframe ?? false;
    const ready = discordActivity?.sdkReady ?? false;
    const authenticated = discordActivity?.isAuthenticated ?? false;
    const user = discordActivity?.discordUser;
    const error = discordActivity?.authError;

    return (
        <div className="setting-group" style={{ border: '1px solid rgba(212, 170, 0, 0.3)', background: 'rgba(10, 13, 21, 0.6)', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
                <Sparkles size={16} style={{ color: 'var(--accent)' }} />
                <label className="setting-label" style={{ color: 'var(--accent)', fontWeight: 'bold', margin: 0 }}>Experiments</label>
                <span style={{ fontSize: '0.65rem', background: 'var(--accent)', color: '#000', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold', letterSpacing: '0.5px' }}>LAB</span>
            </div>

            <ToggleRow
                label="Light Mode"
                description="Use the warm parchment-and-gold light theme."
                value={theme === 'light'}
                onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                first
            />

            <ToggleRow
                label="MUME 2.0"
                description="Play in a room-first view with inline actions and a transcript you can open anytime."
                value={isMumeTwoMode}
                onToggle={() => setIsMumeTwoMode(!isMumeTwoMode)}
            />

            <ToggleRow
                label="Retro Terminal Mode"
                description="Use the terminal-inspired layout, then choose which optional presentation features to enable."
                value={isRetroMode}
                onToggle={() => setIsRetroMode(!isRetroMode)}
            />
            {isRetroMode && <RetroModeSettings />}


            <ToggleRow
                label="Mobile Pro Mode"
                description="Use the full command and target panels on mobile. Turn this off to return to the simpler readability layout."
                value={!isReadabilityMode}
                onToggle={() => setIsReadabilityMode(!isReadabilityMode)}
            />

            <ToggleRow
                label="Keep Log Text on One Line"
                description="Let long lines extend horizontally instead of wrapping. Swipe or scroll sideways to read the rest."
                value={keepLogTextOnOneLine}
                onToggle={() => setKeepLogTextOnOneLine(!keepLogTextOnOneLine)}
            />

            <ToggleRow
                label="One handed mode"
                description="Show portrait mobile command choices in one vertical list, with swipe direction hints."
                value={oneHandedMode}
                onToggle={() => setOneHandedMode(!oneHandedMode)}
            />

            {/* Auto-Save Sessions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ flex: '1 1 200px' }}>
                    <label className="setting-label" style={{ color: 'var(--text-primary)', fontWeight: 'bold', margin: 0 }}>Auto-Save Sessions</label>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Automatically start recording on login and save to archive on logoff.</div>
                </div>
                <button
                    className={`setting-toggle ${autoSaveSessions ? 'active' : ''}`}
                    onClick={() => setAutoSaveSessions(!autoSaveSessions)}
                    style={{ height: '24px', width: '45px', position: 'relative', border: 'none', backgroundColor: autoSaveSessions ? 'var(--accent)' : 'var(--input-bg)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s' }}
                >
                    <div style={{ width: '20px', height: '20px', background: '#fff', borderRadius: '50%', position: 'absolute', top: '2px', left: autoSaveSessions ? '22px' : '2px', transition: 'all 0.3s' }} />
                </button>
            </div>

            {/* Discord Activity Integration Card */}
            <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '2px dashed var(--border-modal)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <label className="setting-label" style={{ color: '#5865F2', fontWeight: 'bold', margin: 0 }}>Discord Integration</label>
                            <span style={{ fontSize: '0.65rem', background: '#5865F2', color: '#fff', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold', letterSpacing: '0.5px' }}>DISCORD</span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>Share character vitals, combat status, and location via Rich Presence.</div>
                    </div>
                    <button
                        className={`setting-toggle ${isDiscordEnabled ? 'active' : ''}`}
                        onClick={() => setIsDiscordEnabled(!isDiscordEnabled)}
                        style={{ height: '24px', width: '45px', position: 'relative', border: 'none', backgroundColor: isDiscordEnabled ? '#5865F2' : 'var(--input-bg)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s' }}
                    >
                        <div style={{ width: '20px', height: '20px', background: '#fff', borderRadius: '50%', position: 'absolute', top: '2px', left: isDiscordEnabled ? '22px' : '2px', transition: 'all 0.3s' }} />
                    </button>
                </div>

                {/* Discord Status and Stats */}
                {isDiscordEnabled && (
                    <div style={{ 
                        background: 'rgba(88, 101, 242, 0.08)', 
                        border: '1px solid rgba(88, 101, 242, 0.2)', 
                        borderRadius: '6px', 
                        padding: '12px', 
                        marginTop: '10px' 
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                            <span style={{ 
                                width: '8px', 
                                height: '8px', 
                                borderRadius: '50%', 
                                display: 'inline-block',
                                backgroundColor: !isIframe ? '#64748b' : authenticated ? '#22c55e' : error ? '#ef4444' : '#eab308'
                            }} />
                            <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>
                                {!isIframe 
                                    ? 'Inactive (Outside Discord Activity)' 
                                    : authenticated 
                                        ? `Connected as ${user?.username || 'Discord User'}` 
                                        : error 
                                            ? 'Authentication Failed' 
                                            : 'Connecting to Discord...'}
                            </span>
                        </div>

                        {/* Error info if auth failed */}
                        {isIframe && error && (
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', color: '#ef4444', fontSize: '0.7rem', marginTop: '6px' }}>
                                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Help prompt if running outside iframe */}
                        {!isIframe && (
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', color: 'var(--text-dim)', fontSize: '0.7rem', marginTop: '6px' }}>
                                <Info size={14} style={{ flexShrink: 0, marginTop: '1px', color: '#5865F2' }} />
                                <span>Play directly inside a Discord Server Voice Channel as an Activity to enable live status updates.</span>
                            </div>
                        )}

                        {/* Action buttons if connected */}
                        {isIframe && ready && (
                            <button
                                onClick={() => discordActivity?.openInviteDialog()}
                                style={{
                                    marginTop: '10px',
                                    width: '100%',
                                    padding: '6px 12px',
                                    background: '#5865F2',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    transition: 'background 0.2s'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.background = '#4752C4'}
                                onMouseLeave={(e) => e.currentTarget.style.background = '#5865F2'}
                            >
                                <UserPlus size={14} />
                                <span>Invite Friends to Play</span>
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
