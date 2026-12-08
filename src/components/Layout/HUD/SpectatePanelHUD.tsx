/**
 * @file SpectatePanelHUD.tsx
 * @description Unified draggable HUD panel for spectate view switching, queue controls, and DVR playback.
 */

// --- Logic Section ---
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, ChevronUp, Eye, Timer, User, X, Zap } from 'lucide-react';
import { useGame } from '../../../context/GameContext';
import { useModeStore } from '../../../stores/useModeStore';
import { useSpectatePanelDrag } from '../../../hooks/useSpectatePanelDrag';
import { formatDvrDuration, SpectateDvrSection, useSpectateDvrMetrics } from './SpectateDvrSection';
import './SpectatePanelHUD.css';

const SNOOP_ROTATION_MS = 5 * 60 * 1000;
const MINIMIZED_KEY = 'mume-spectate-panel-minimized';
const LEGACY_MINIMIZED_KEY = 'mume-spectate-queue-minimized';

const readInitialMinimized = () => {
    const saved = localStorage.getItem(MINIMIZED_KEY);
    if (saved !== null) return saved === 'true';
    return localStorage.getItem(LEGACY_MINIMIZED_KEY) === 'true';
};

// --- Render Section ---
export const SpectatePanelHUD: React.FC = () => {
    const { characterName, removeFromQueue, rotateQueue } = useGame();
    const {
        isSpectating,
        spectateTarget,
        spectateQueue,
        lastSnoopStartTime,
        activeView,
        setActiveView,
    } = useModeStore();

    const [now, setNow] = useState(() => Date.now());
    const [isMinimized, setIsMinimized] = useState(readInitialMinimized);
    const { position, dragHandlers } = useSpectatePanelDrag();
    const { spectateBuffer, lagMs } = useSpectateDvrMetrics(now);

    useEffect(() => {
        if (!isSpectating) return;
        setNow(Date.now());
        const interval = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(interval);
    }, [isSpectating]);

    useEffect(() => {
        localStorage.setItem(MINIMIZED_KEY, String(isMinimized));
    }, [isMinimized]);

    if (!isSpectating) return null;

    const queue = spectateQueue || [];
    const hasTarget = Boolean(spectateTarget && spectateTarget !== 'None');
    const showQueueSection = hasTarget || queue.length > 0;
    const targetLabel = hasTarget ? spectateTarget! : 'Spectatee';
    const selfLabel = characterName?.trim() || 'You';

    const remainingMs = lastSnoopStartTime
        ? Math.max(0, SNOOP_ROTATION_MS - (now - lastSnoopStartTime))
        : 0;
    const mins = Math.floor(remainingMs / 60000);
    const secs = Math.floor((remainingMs % 60000) / 1000);
    const timerStr = `${mins}:${secs.toString().padStart(2, '0')}`;

    return createPortal(
        <div
            className={`spectate-panel-hud${isMinimized ? ' is-minimized' : ''}${!spectateBuffer.isLive ? ' is-rewound' : ''}`}
            style={position ? { right: `${position.right}px`, top: `${position.top}px` } : undefined}
            role="region"
            aria-label="Spectate controls"
            {...dragHandlers}
        >
            <div className="spectate-hud-header">
                <div className="spectate-hud-title">
                    <Eye size={13} className="hud-icon" />
                    <span>Spectate</span>
                </div>
                <div className="spectate-hud-header-actions">
                    {isMinimized && (
                        spectateBuffer.isLive ? (
                            <span className="spectate-live-pill is-compact">
                                <span className="spectate-live-dot" aria-hidden="true" />
                                LIVE
                            </span>
                        ) : (
                            <button
                                type="button"
                                className="spectate-dvr-btn spectate-live-jump-btn is-compact"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    spectateBuffer.jumpToLive();
                                }}
                                title="Jump back to live"
                            >
                                <Zap size={10} />
                                <span>{lagMs > 1000 ? `-${formatDvrDuration(lagMs)}` : 'LIVE'}</span>
                            </button>
                        )
                    )}
                    {showQueueSection && lastSnoopStartTime && (
                        <div className="spectate-hud-timer" title="Time until next queue rotation">
                            <Timer size={12} className="hud-icon" />
                            <span className="hud-timer">{timerStr}</span>
                        </div>
                    )}
                    <button
                        type="button"
                        className="spectate-minimize-btn"
                        aria-label={isMinimized ? 'Expand spectate controls' : 'Minimize spectate controls'}
                        title={isMinimized ? 'Expand spectate controls' : 'Minimize spectate controls'}
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsMinimized(prev => !prev);
                        }}
                    >
                        {isMinimized ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                    </button>
                </div>
            </div>

            <div className="spectate-view-toggle" role="group" aria-label="Perspective">
                <button
                    type="button"
                    className={`spectate-view-btn${activeView === 'self' ? ' is-active is-self' : ''}`}
                    aria-pressed={activeView === 'self'}
                    onClick={() => setActiveView('self')}
                    title={`Switch to your view (${selfLabel})`}
                >
                    <User size={12} />
                    <span>{selfLabel}</span>
                </button>
                <button
                    type="button"
                    className={`spectate-view-btn${activeView === 'target' ? ' is-active is-target' : ''}`}
                    aria-pressed={activeView === 'target'}
                    onClick={() => setActiveView('target')}
                    title={`Switch to ${targetLabel}'s view`}
                >
                    <Eye size={12} />
                    <span>{targetLabel}</span>
                </button>
            </div>

            {!isMinimized && (
                <>
                    {showQueueSection && (
                        <div className="spectate-queue-section">
                            <div className="spectate-hud-current">
                                <div className="hud-current-info">
                                    <User size={16} className="hud-icon-active" />
                                    <span className="hud-current-name">{spectateTarget || 'None'}</span>
                                </div>
                                <div className="hud-current-actions">
                                    {queue.length > 0 && (
                                        <button
                                            type="button"
                                            className="hud-action-btn next-btn"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                rotateQueue(true);
                                            }}
                                            title="Next Player (Cycle to bottom)"
                                        >
                                            <ChevronRight size={15} />
                                            <span>NEXT</span>
                                        </button>
                                    )}
                                    {hasTarget && (
                                        <button
                                            type="button"
                                            className="hud-action-btn stop-btn"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                rotateQueue(false);
                                            }}
                                            title="Stop Current"
                                            aria-label="Stop current spectate target"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {queue.length > 0 && (
                                <div className="spectate-hud-list">
                                    <div className="hud-list-header">
                                        <ChevronRight size={13} className="hud-icon" />
                                        <span>Next in Queue</span>
                                    </div>
                                    {queue.map((name, i) => (
                                        <div key={`${name}-${i}`} className="hud-list-item">
                                            <span className="queue-name">{name}</span>
                                            <button
                                                type="button"
                                                className="remove-queue-btn"
                                                onClick={() => removeFromQueue(name)}
                                                title={`Remove ${name} from queue`}
                                                aria-label={`Remove ${name} from queue`}
                                            >
                                                <X size={13} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <SpectateDvrSection now={now} />
                </>
            )}
        </div>,
        document.body
    );
};
