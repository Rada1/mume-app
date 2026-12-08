/**
 * @file TimerExpiryToast.tsx
 * @description Main-screen alert for effect timers inside their final minute.
 */

import React from 'react';
import { Timer } from 'lucide-react';
import { useEffectTimerStore } from '../../stores/useEffectTimerStore';
import { useActiveEffectTimers } from '../../hooks/useActiveEffectTimers';
import { useModeStore } from '../../stores/useModeStore';
import { useUI } from '../../context/GameContext';
import { EffectTimer } from '../../types';
import { getEffectTimerTone, isSpellEffectTimer } from '../../utils/effectTimerUtils';
import './TimerExpiryToast.css';

const WARNING_WINDOW_MS = 60_000;
const START_VISIBLE_MS = 3_000;
const EXIT_MS = 220;

type TimerToastMode = 'started' | 'ending' | 'ended';

interface TimerEventToastState {
    timer: EffectTimer;
    mode: 'started' | 'ended';
    eventAt: number;
    exiting: boolean;
}

const getUrgentTimer = (timers: EffectTimer[], now: number) => (
    timers
        .filter(timer => {
            if (!timer.expiresAt) return false;
            const remainingMs = timer.expiresAt - now;
            return remainingMs > 0 && remainingMs <= WARNING_WINDOW_MS;
        })
        .sort((a, b) => (a.expiresAt || Infinity) - (b.expiresAt || Infinity))[0] || null
);

const formatDuration = (ms?: number) => {
    if (!ms) return 'active';
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.ceil(total / 60);
    const seconds = total % 60;
    if (minutes > 0) return `${minutes}m`;
    return `${seconds}s`;
};

const formatStopwatch = (milliseconds: number) => {
    const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (totalMinutes >= 60) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }
    return `${totalMinutes}m ${seconds.toString().padStart(2, '0')}s`;
};

const getTimerBody = (mode: TimerToastMode, timer: EffectTimer, now: number, eventAt = now) => {
    if (mode === 'started') {
        return {
            detail: isSpellEffectTimer(timer.kind)
                ? formatStopwatch(now - timer.startedAt)
                : formatDuration(timer.durationMs),
            label: isSpellEffectTimer(timer.kind) ? `${timer.name} Up` : `${timer.name} timer started`
        };
    }
    if (mode === 'ended') {
        const activeDuration = eventAt - timer.startedAt;
        return {
            detail: formatStopwatch(activeDuration),
            label: `${timer.name} Down`
        };
    }
    const remainingMs = Math.max(0, (timer.expiresAt || now) - now);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    return {
        detail: `${remainingSeconds}s`,
        label: `${timer.name} timer ending in ${remainingSeconds} seconds`
    };
};

export const TimerExpiryToast: React.FC = () => {
    const activeTimers = useActiveEffectTimers();
    const timers = React.useMemo(() => activeTimers.filter(timer => !isSpellEffectTimer(timer.kind)), [activeTimers]);
    const playerCharacter = useEffectTimerStore(state => state.currentCharacter);
    const clearExpired = useEffectTimerStore(state => state.clearExpired);
    const { spectateBuffer } = useUI();
    const isViewingSpectateTarget = useModeStore(state => state.isSpectating && state.activeView === 'target');
    const spectateTarget = useModeStore(state => state.spectateTarget);
    const currentCharacter = isViewingSpectateTarget ? `spectate:${spectateTarget || ''}` : playerCharacter;
    const [now, setNow] = React.useState(Date.now());
    const timerNow = isViewingSpectateTarget && Number.isFinite(spectateBuffer.displayCutoff)
        ? spectateBuffer.displayCutoff
        : now;
    const [eventToast, setEventToast] = React.useState<TimerEventToastState | null>(null);
    const knownTimersRef = React.useRef<Map<string, EffectTimer> | null>(null);
    const knownCharacterRef = React.useRef<string | null | undefined>(undefined);
    const wasLiveRef = React.useRef(spectateBuffer.isLive);
    const hideTimerRef = React.useRef<number | null>(null);
    const clearTimerRef = React.useRef<number | null>(null);

    React.useEffect(() => {
        const interval = window.setInterval(() => {
            setNow(Date.now());
            clearExpired();
        }, 1000);
        return () => window.clearInterval(interval);
    }, [clearExpired]);

    React.useEffect(() => {
        const currentById = new Map(timers.map(timer => [timer.id, timer]));
        const previousById = knownTimersRef.current;
        const characterChanged = knownCharacterRef.current !== undefined
            && knownCharacterRef.current !== currentCharacter;
        const historicalSpectateView = isViewingSpectateTarget && !spectateBuffer.isLive;
        const returnedToLive = isViewingSpectateTarget && spectateBuffer.isLive && !wasLiveRef.current;

        if (!previousById || characterChanged || historicalSpectateView || returnedToLive) {
            knownTimersRef.current = currentById;
            knownCharacterRef.current = currentCharacter;
            wasLiveRef.current = spectateBuffer.isLive;
            setEventToast(null);
            return;
        }

        const newTimers = timers.filter(timer => previousById.get(timer.id)?.startedAt !== timer.startedAt);
        const newestTimer = newTimers.sort((a, b) => b.startedAt - a.startedAt)[0];
        const endedTimer = newestTimer ? null : Array.from(previousById.values())
            .filter(timer => !currentById.has(timer.id) && isSpellEffectTimer(timer.kind))
            .sort((a, b) => b.startedAt - a.startedAt)[0] || null;

        if (newestTimer || endedTimer) {
            if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
            if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
            const mode = newestTimer ? 'started' : 'ended';
            const eventTimer = newestTimer || endedTimer!;
            const eventAt = timerNow;
            setEventToast({ timer: eventTimer, mode, eventAt, exiting: false });
            hideTimerRef.current = window.setTimeout(() => {
                setEventToast(previous => previous ? { ...previous, exiting: true } : previous);
                clearTimerRef.current = window.setTimeout(() => {
                    setEventToast(null);
                }, EXIT_MS);
            }, START_VISIBLE_MS);
        }

        knownTimersRef.current = currentById;
        knownCharacterRef.current = currentCharacter;
        wasLiveRef.current = spectateBuffer.isLive;
    }, [currentCharacter, isViewingSpectateTarget, spectateBuffer.isLive, timerNow, timers]);

    React.useEffect(() => () => {
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    }, []);

    const urgentTimer = React.useMemo(() => getUrgentTimer(timers, timerNow), [timerNow, timers]);
    const mode: TimerToastMode | null = eventToast?.mode || (urgentTimer ? 'ending' : null);
    const activeTimer = eventToast?.timer || urgentTimer;
    if (isViewingSpectateTarget && !spectateBuffer.isLive) return null;
    if (!mode || !activeTimer) return null;

    const isSpellEvent = (mode === 'started' || mode === 'ended') && isSpellEffectTimer(activeTimer.kind);
    const timerTone = getEffectTimerTone(activeTimer.kind);
    const body = getTimerBody(mode, activeTimer, timerNow, eventToast?.eventAt);

    return (
        <div
            className={`timer-expiry-toast is-${mode}${timerTone ? ` is-${timerTone}-timer` : ''}${isSpellEvent ? ' is-spell-event' : ''}${eventToast?.exiting ? ' is-exiting' : ''}`}
            role="status"
            aria-live="polite"
            aria-label={body.label}
        >
            {mode === 'started' || mode === 'ended' ? (
                <div className="timer-expiry-copy is-started">
                    <span className="timer-expiry-name">
                        {isSpellEvent ? body.label : activeTimer.name.toLowerCase()}
                    </span>
                    {isSpellEvent ? (
                        <span className="timer-expiry-time-group">
                            <Timer size={11} aria-hidden="true" />
                            <span className="timer-expiry-seconds">{body.detail}</span>
                        </span>
                    ) : <span className="timer-expiry-seconds">{body.detail}</span>}
                </div>
            ) : (
                <div className="timer-expiry-copy">
                    <span className="timer-expiry-name">{activeTimer.name}</span>
                    <span className="timer-expiry-seconds">{body.detail}</span>
                </div>
            )}
        </div>
    );
};
