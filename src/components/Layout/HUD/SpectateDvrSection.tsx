/**
 * @file SpectateDvrSection.tsx
 * @description DVR scrubber, rewind presets, and playback controls inside the unified spectate panel.
 */

// --- Logic Section ---
import React, { useCallback, useMemo, useRef } from 'react';
import { Pause, Play, Zap } from 'lucide-react';
import { useUI } from '../../../context/GameContext';
import { useMessageStore } from '../../../stores/useMessageStore';
import { Message } from '../../../types';

interface SnoopTaggedMessage extends Message {
    isSnoop?: boolean;
}

const REWIND_OPTIONS = [
    { label: '30s', ms: 30_000 },
    { label: '5m', ms: 300_000 },
    { label: '15m', ms: 900_000 },
    { label: '30m', ms: 1_800_000 },
] as const;

export const formatDvrDuration = (ms: number): string => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(minutes / 60);
    if (hours > 0) return `${hours}h ${(minutes % 60).toString().padStart(2, '0')}m`;
    if (minutes > 0) return `${minutes}m ${(totalSeconds % 60).toString().padStart(2, '0')}s`;
    return `${totalSeconds}s`;
};

export const useSpectateDvrMetrics = (now: number) => {
    const { spectateBuffer } = useUI();
    const messages = useMessageStore(s => s.spectate);

    const sessionStart = useMemo(() => {
        for (let i = 0; i < messages.length; i++) {
            const m = messages[i] as SnoopTaggedMessage;
            if (m.isSnoop || m.type === 'snoop' || m.type === 'snoop-command' || m.type === 'snoop-vitals') {
                return m.timestamp;
            }
        }
        return messages.length > 0 ? messages[0].timestamp : now;
    }, [messages, now]);

    const sessionDurationMs = Math.max(0, now - sessionStart);
    const currentPositionMs = spectateBuffer.isLive
        ? sessionDurationMs
        : Math.max(0, spectateBuffer.displayCutoff - sessionStart);
    const progress = sessionDurationMs > 0
        ? Math.min(100, (currentPositionMs / sessionDurationMs) * 100)
        : 100;
    const lagMs = spectateBuffer.isLive ? 0 : Math.max(0, sessionDurationMs - currentPositionMs);

    return {
        spectateBuffer,
        sessionStart,
        sessionDurationMs,
        currentPositionMs,
        progress,
        lagMs,
    };
};

interface SpectateDvrSectionProps {
    now: number;
}

// --- Render Section ---
export const SpectateDvrSection: React.FC<SpectateDvrSectionProps> = ({ now }) => {
    const scrubberRef = useRef<HTMLDivElement>(null);
    const {
        spectateBuffer,
        sessionStart,
        sessionDurationMs,
        currentPositionMs,
        progress,
        lagMs,
    } = useSpectateDvrMetrics(now);

    const handleScrubberClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        const rect = scrubberRef.current?.getBoundingClientRect();
        if (!rect || sessionDurationMs <= 0) return;
        const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ts = sessionStart + pct * sessionDurationMs;
        if (ts >= Date.now() - 2000) {
            spectateBuffer.jumpToLive();
        } else {
            spectateBuffer.seekTo(ts);
        }
    }, [sessionStart, sessionDurationMs, spectateBuffer]);

    return (
        <div className="spectate-dvr-section" aria-label="Spectate DVR controls">
            <div className="spectate-dvr-header">
                <span className="spectate-section-label">DVR</span>
                <div className="spectate-dvr-status">
                    {spectateBuffer.isLive ? (
                        <span className="spectate-live-pill">
                            <span className="spectate-live-dot" aria-hidden="true" />
                            LIVE
                        </span>
                    ) : (
                        <>
                            {lagMs > 1000 && (
                                <span className="spectate-dvr-lag">-{formatDvrDuration(lagMs)}</span>
                            )}
                            <button
                                type="button"
                                className="spectate-dvr-btn spectate-live-jump-btn"
                                onClick={spectateBuffer.jumpToLive}
                                title="Jump back to live"
                            >
                                <Zap size={11} />
                                <span>LIVE</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {sessionDurationMs > 5000 && (
                <div className="spectate-dvr-scrubber-wrap" data-no-drag="true">
                    <div className="spectate-dvr-times">
                        <span>0:00</span>
                        <span className="spectate-dvr-position">
                            {formatDvrDuration(currentPositionMs)} / {formatDvrDuration(sessionDurationMs)}
                        </span>
                    </div>
                    <div
                        ref={scrubberRef}
                        className="spectate-dvr-scrubber"
                        role="slider"
                        aria-label="Spectate DVR timeline"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(sessionDurationMs / 1000)}
                        aria-valuenow={Math.round(currentPositionMs / 1000)}
                        onClick={handleScrubberClick}
                    >
                        <div
                            className={`spectate-dvr-scrubber-fill${spectateBuffer.isLive ? ' is-live' : ''}`}
                            style={{ width: `${progress}%` }}
                        />
                        <div
                            className="spectate-dvr-scrubber-thumb"
                            style={{ left: `${progress}%` }}
                        />
                    </div>
                </div>
            )}

            <div className="spectate-dvr-presets">
                <span className="spectate-dvr-presets-label">Back:</span>
                {REWIND_OPTIONS.map(opt => {
                    const canGoBack = sessionDurationMs >= opt.ms;
                    return (
                        <button
                            key={opt.label}
                            type="button"
                            className="spectate-dvr-btn"
                            disabled={!canGoBack}
                            onClick={() => spectateBuffer.goBack(opt.ms)}
                        >
                            -{opt.label}
                        </button>
                    );
                })}
                <button
                    type="button"
                    className="spectate-dvr-btn"
                    disabled={sessionDurationMs <= 5000}
                    onClick={() => spectateBuffer.seekTo(sessionStart)}
                >
                    Start
                </button>
            </div>

            {!spectateBuffer.isLive && (
                <button
                    type="button"
                    className="spectate-dvr-btn spectate-dvr-play-btn"
                    onClick={spectateBuffer.isPlaying ? spectateBuffer.pause : spectateBuffer.play}
                >
                    {spectateBuffer.isPlaying ? <><Pause size={11} /> Pause</> : <><Play size={11} /> Play</>}
                </button>
            )}
        </div>
    );
};
