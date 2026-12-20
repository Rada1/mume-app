/**
 * @file ExperimentalSettings.tsx
 * @description Labs, developer diagnostics, and Discord Activity SDK integration settings.
 */

import React from 'react';
import { AlertCircle, Info, UserPlus } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useGame } from '../../context/GameContext';
import { ToggleRow } from './SettingHelpers';

// --- Component ---

export const ExperimentalSettings: React.FC = () => {
    const isMumeTwoMode = useSettingsStore(s => s.isMumeTwoMode);
    const setIsMumeTwoMode = useSettingsStore(s => s.setIsMumeTwoMode);
    const showDebugEchoes = useSettingsStore(s => s.showDebugEchoes);
    const setShowDebugEchoes = useSettingsStore(s => s.setShowDebugEchoes);

    const isDiscordEnabled = useSettingsStore(s => s.isDiscordEnabled ?? true);
    const setIsDiscordEnabled = useSettingsStore(s => s.setIsDiscordEnabled);
    const { discordActivity } = useGame();

    const isIframe = discordActivity?.isDiscordIframe ?? false;
    const ready = discordActivity?.sdkReady ?? false;
    const authenticated = discordActivity?.isAuthenticated ?? false;
    const user = discordActivity?.discordUser;
    const error = discordActivity?.authError;

    return (
        <div style={{ paddingTop: '12px' }}>
            <ToggleRow
                first
                label="MUME 2.0"
                badge="LAB"
                description="Play in a room-first view with inline actions and a transcript you can open anytime."
                value={isMumeTwoMode}
                onToggle={() => setIsMumeTwoMode(!isMumeTwoMode)}
            />

            <ToggleRow
                label="Debug Messages"
                badge="DEV"
                description="Show technical client echoes (e.g. mapper coordinates)."
                value={showDebugEchoes}
                onToggle={() => setShowDebugEchoes(!showDebugEchoes)}
            />

            {/* Discord Activity Integration */}
            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-modal)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <label className="setting-label" style={{ color: '#5865F2', fontWeight: 'bold', margin: 0 }}>Discord Integration</label>
                            <span style={{ fontSize: '0.62rem', background: '#5865F2', color: '#fff', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold', letterSpacing: '0.04em' }}>DISCORD</span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>
                            Share character vitals, combat status, and location via Rich Presence.
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-label="Discord Integration"
                        aria-checked={isDiscordEnabled}
                        className={`setting-toggle ${isDiscordEnabled ? 'active' : ''}`}
                        onClick={() => setIsDiscordEnabled(!isDiscordEnabled)}
                        style={{ height: '24px', width: '45px', flexShrink: 0, position: 'relative', border: 'none', backgroundColor: isDiscordEnabled ? '#5865F2' : 'var(--input-bg)', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.3s' }}
                    >
                        <div style={{ width: '20px', height: '20px', background: '#fff', borderRadius: '50%', position: 'absolute', top: '2px', left: isDiscordEnabled ? '22px' : '2px', transition: 'all 0.3s' }} />
                    </button>
                </div>

                {isDiscordEnabled && (
                    <div style={{
                        background: 'rgba(88, 101, 242, 0.08)',
                        border: '1px solid rgba(88, 101, 242, 0.2)',
                        borderRadius: '6px',
                        padding: '12px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                            <span style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                display: 'inline-block',
                                backgroundColor: !isIframe ? '#64748b' : authenticated ? '#22c55e' : error ? '#ef4444' : '#eab308',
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

                        {isIframe && error && (
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', color: '#ef4444', fontSize: '0.7rem', marginTop: '6px' }}>
                                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                                <span>{error}</span>
                            </div>
                        )}

                        {!isIframe && (
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', color: 'var(--text-dim)', fontSize: '0.7rem', marginTop: '6px' }}>
                                <Info size={14} style={{ flexShrink: 0, marginTop: '1px', color: '#5865F2' }} />
                                <span>Play directly inside a Discord Server Voice Channel as an Activity to enable live status updates.</span>
                            </div>
                        )}

                        {isIframe && ready && (
                            <button
                                type="button"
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
                                }}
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
