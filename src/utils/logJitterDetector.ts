/**
 * @file logJitterDetector.ts
 * @description Passive detector for rapid vertical stutter/oscillation in the game message log.
 * Zero polling when idle: only samples on scroll, ResizeObserver, or scrollToBottom events.
 */

// --- Types Section ---
export interface LogJitterSample {
    t: number;
    event: string;
    scrollTop: number;
    scrollHeight: number;
    clientHeight: number;
    rectTop: number;
    rectWidth: number;
    promptH: number;
    footerH: number;
    fontSize: string;
    locked: boolean;
    auto: boolean;
    readingHistory: boolean;
    totalSize?: number;
    anchorIndex?: number;
    anchorTop?: number;
    anchorHeight?: number;
}

export interface LogJitterEpisode {
    id: number;
    startedAt: string;
    durationMs: number;
    reversals: Record<string, number>;
    scrollSources: Record<string, number>;
    environment: {
        dpr: number;
        innerWidth: number;
        innerHeight: number;
        retro: boolean;
        obsidian: boolean;
        immersion: boolean;
        classic: boolean;
        keepOneLine: boolean;
    };
    samples: LogJitterSample[];
}

interface AxisTracker {
    lastValue: number | null;
    lastDir: -1 | 0 | 1;
    lastAnchorIndex?: number;
    reversals: number[];
}

// --- Configuration Section ---
const WINDOW_MS = 600;
const REVERSAL_THRESHOLD = 4;
const MIN_DELTA = 0.5;
const MAX_RING_SAMPLES = 40;
const MAX_EPISODE_SAMPLES = 60;
const MAX_EPISODES = 5;
const EPISODE_COOLDOWN_MS = 800;

const TRACKED_AXES = ['scrollTop', 'scrollHeight', 'clientHeight', 'rectTop', 'anchorTop'] as const;
type TrackedAxis = (typeof TRACKED_AXES)[number];

declare global {
    interface Window {
        __LOG_JITTER_REPORTS__?: LogJitterEpisode[];
    }
}

// --- Detector Section ---
class LogJitterDetector {
    private enabled = false;
    private listeners = new Set<() => void>();
    private ring: LogJitterSample[] = [];
    private episodes: LogJitterEpisode[] = [];
    private nextId = 1;
    private trackers: Record<TrackedAxis, AxisTracker> = this.createTrackers();
    private activeEpisode: {
        startedPerf: number;
        startedAt: string;
        lastReversalPerf: number;
        reversals: Record<string, number>;
        scrollSources: Record<string, number>;
        samples: LogJitterSample[];
    } | null = null;
    private recentScrollSources: Array<{ t: number; source: string }> = [];
    private envProvider: (() => LogJitterEpisode['environment']) | null = null;

    private createTrackers(): Record<TrackedAxis, AxisTracker> {
        return {
            scrollTop: { lastValue: null, lastDir: 0, reversals: [] },
            scrollHeight: { lastValue: null, lastDir: 0, reversals: [] },
            clientHeight: { lastValue: null, lastDir: 0, reversals: [] },
            rectTop: { lastValue: null, lastDir: 0, reversals: [] },
            anchorTop: { lastValue: null, lastDir: 0, reversals: [] },
        };
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    setEnabled(next: boolean): void {
        if (this.enabled === next) return;
        this.enabled = next;
        this.listeners.forEach(listener => listener());
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }

    setEnvironmentProvider(provider: () => LogJitterEpisode['environment']): void {
        this.envProvider = provider;
    }

    recordScrollCall(source: string, now = performance.now()): void {
        const t = Math.round(now);
        this.recentScrollSources.push({ t, source });
        while (this.recentScrollSources.length > 40) this.recentScrollSources.shift();
        if (this.activeEpisode) {
            this.activeEpisode.scrollSources[source] = (this.activeEpisode.scrollSources[source] ?? 0) + 1;
        }
    }

    recordSample(sample: LogJitterSample): void {
        this.ring.push(sample);
        if (this.ring.length > MAX_RING_SAMPLES) this.ring.shift();

        if (this.activeEpisode && sample.t - this.activeEpisode.lastReversalPerf > EPISODE_COOLDOWN_MS) {
            this.finalizeEpisode();
        }

        let maxReversals = 0;
        const axisCounts: Record<string, number> = {};

        for (const axis of TRACKED_AXES) {
            const value = sample[axis];
            if (typeof value !== 'number' || Number.isNaN(value)) continue;
            const tracker = this.trackers[axis];

            if (axis === 'anchorTop' && tracker.lastAnchorIndex !== sample.anchorIndex) {
                tracker.lastAnchorIndex = sample.anchorIndex;
                tracker.lastValue = value;
                tracker.lastDir = 0;
                continue;
            }

            if (tracker.lastValue !== null) {
                const delta = value - tracker.lastValue;
                if (Math.abs(delta) >= MIN_DELTA) {
                    const dir: -1 | 1 = delta > 0 ? 1 : -1;
                    if (tracker.lastDir !== 0 && dir !== tracker.lastDir) {
                        tracker.reversals.push(sample.t);
                    }
                    tracker.lastDir = dir;
                    tracker.lastValue = value;
                }
            } else {
                tracker.lastValue = value;
            }

            const cutoff = sample.t - WINDOW_MS;
            while (tracker.reversals.length > 0 && tracker.reversals[0] < cutoff) {
                tracker.reversals.shift();
            }
            if (tracker.reversals.length > 0) {
                axisCounts[axis] = tracker.reversals.length;
                if (tracker.reversals.length > maxReversals) {
                    maxReversals = tracker.reversals.length;
                }
            }
        }

        if (maxReversals >= REVERSAL_THRESHOLD) {
            if (!this.activeEpisode) {
                const scrollSources: Record<string, number> = {};
                const sourceCutoff = sample.t - WINDOW_MS;
                for (const entry of this.recentScrollSources) {
                    if (entry.t >= sourceCutoff) {
                        scrollSources[entry.source] = (scrollSources[entry.source] ?? 0) + 1;
                    }
                }
                this.activeEpisode = {
                    startedPerf: sample.t,
                    startedAt: new Date().toISOString(),
                    lastReversalPerf: sample.t,
                    reversals: { ...axisCounts },
                    scrollSources,
                    samples: this.ring.slice(-20),
                };
            } else {
                this.activeEpisode.lastReversalPerf = sample.t;
                for (const [axis, count] of Object.entries(axisCounts)) {
                    this.activeEpisode.reversals[axis] = Math.max(this.activeEpisode.reversals[axis] ?? 0, count);
                }
                if (this.activeEpisode.samples.length < MAX_EPISODE_SAMPLES) {
                    this.activeEpisode.samples.push(sample);
                }
            }
        } else if (this.activeEpisode) {
            if (this.activeEpisode.samples.length < MAX_EPISODE_SAMPLES) {
                this.activeEpisode.samples.push(sample);
            }
        }
    }

    finalizeEpisode(): void {
        if (!this.activeEpisode) return;
        const ep = this.activeEpisode;
        this.activeEpisode = null;
        const episode: LogJitterEpisode = {
            id: this.nextId++,
            startedAt: ep.startedAt,
            durationMs: Math.max(0, ep.lastReversalPerf - ep.startedPerf),
            reversals: ep.reversals,
            scrollSources: ep.scrollSources,
            environment: this.envProvider ? this.envProvider() : {
                dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
                innerWidth: typeof window !== 'undefined' ? window.innerWidth : 0,
                innerHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
                retro: false,
                obsidian: false,
                immersion: false,
                classic: false,
                keepOneLine: false,
            },
            samples: ep.samples,
        };
        this.episodes.push(episode);
        if (this.episodes.length > MAX_EPISODES) this.episodes.shift();
        this.syncWindow();
        if (typeof console !== 'undefined') {
            console.warn(
                `[LogJitter] Episode #${episode.id} captured (${episode.durationMs}ms)`,
                { reversals: episode.reversals, scrollSources: episode.scrollSources }
            );
        }
    }

    getEpisodes(): LogJitterEpisode[] {
        if (this.activeEpisode) this.finalizeEpisode();
        return [...this.episodes];
    }

    clear(): void {
        this.activeEpisode = null;
        this.ring = [];
        this.episodes = [];
        this.recentScrollSources = [];
        this.trackers = this.createTrackers();
        this.syncWindow();
    }

    formatSummary(): { summary: string; json: string } {
        const episodes = this.getEpisodes();
        if (episodes.length === 0) {
            return {
                summary: this.enabled
                    ? '[LogJitter] No stutter episodes captured yet. Keep playing — it records automatically when the log bounces vertically.'
                    : '[LogJitter] Capture is off by default to avoid forced layout overhead. Run /jitter on to start recording.',
                json: '[]',
            };
        }
        const latest = episodes[episodes.length - 1];
        const axes = Object.entries(latest.reversals).map(([k, v]) => `${k}:${v}`).join(', ') || 'none';
        const sources = Object.entries(latest.scrollSources).map(([k, v]) => `${k}:${v}`).join(', ') || 'none';
        const summary = `[LogJitter] ${episodes.length} episode(s) captured. Latest #${latest.id} (${latest.durationMs}ms) — bouncing: [${axes}] | scrollToBottom: [${sources}].`;
        return { summary, json: JSON.stringify(episodes) };
    }

    private syncWindow(): void {
        if (typeof window !== 'undefined') {
            window.__LOG_JITTER_REPORTS__ = [...this.episodes];
        }
    }
}

export const logJitterDetector = new LogJitterDetector();
