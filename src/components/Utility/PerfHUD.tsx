/** @file PerfHUD.tsx — Live client performance measurements and reset controls. */
import React, { useState, useEffect } from 'react';
import { perfMonitor } from '../../utils/perfMonitor';
import { useMessageStore } from '../../stores/useMessageStore';
import { getFastMapMetrics } from '../Mapper/performance/fastMapTelemetry';
import { resetLogStabilityTelemetry, sampleLogStabilityTelemetry } from '../../utils/logStabilityTelemetry';
import { logJitterDetector } from '../../utils/logJitterDetector';

// --- Logic Section ---
const PERF_FLAG = 'mume_perf_hud';

const fmtMs = (ms: number | null | undefined) =>
    ms == null ? '—' : `${ms.toFixed(1)}ms`;
const fmtKB = (bytes: number | null | undefined) =>
    bytes == null ? '—' : `${(bytes / 1024).toFixed(0)}KB`;

const Row: React.FC<{ label: string; value: React.ReactNode; warn?: boolean }> = ({ label, value, warn }) => (
    <div data-perf-label={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ color: '#888' }}>{label}</span>
        <span style={{ color: warn ? '#ff6b6b' : '#7dd3fc', fontWeight: 600 }}>{value}</span>
    </div>
);

export const PerfHUD: React.FC = () => {
    const [isVisible, setIsVisible] = useState(() => {
        try { return localStorage.getItem(PERF_FLAG) === '1'; } catch { return false; }
    });
    const [snap, setSnap] = useState<ReturnType<typeof perfMonitor.getSnapshot> | null>(null);

    const [logStability, setLogStability] = useState<ReturnType<typeof sampleLogStabilityTelemetry> | null>(null);

    // Toggle: Ctrl+Shift+P (desktop) or window.__PERF__.toggle()
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.shiftKey && (e.key === 'P' || e.key === 'p')) {
                e.preventDefault();
                setIsVisible(v => !v);
            }
        };
        window.addEventListener('keydown', onKey);
        (perfMonitor as any).toggle = () => setIsVisible(v => !v);
        (perfMonitor as any).show = () => setIsVisible(true);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Drive the collector on/off with visibility so it costs nothing when hidden.
    useEffect(() => {
        perfMonitor.enabled = isVisible;
        logJitterDetector.setEnabled(isVisible);
        window.dispatchEvent(new CustomEvent('mume-perf-hud-toggle', { detail: { enabled: isVisible } }));
        try {
            if (isVisible) localStorage.setItem(PERF_FLAG, '1');
            else localStorage.removeItem(PERF_FLAG);
        } catch { }
        if (!isVisible) return;
        const id = setInterval(() => {
            // Never force style/layout reads from a React render during socket updates.
            setLogStability(sampleLogStabilityTelemetry());
            setSnap(perfMonitor.getSnapshot());
        }, 500);
        return () => clearInterval(id);
    }, [isVisible]);

    const userMsgCount = useMessageStore(s => s.user.length);
    const fastMap = getFastMapMetrics();
    const jitterEpisodes = isVisible && snap ? logJitterDetector.getEpisodes().length : 0;

    if (!isVisible || !snap) return null;

    const heapPct = snap.heapUsedMB && snap.heapLimitMB
        ? (snap.heapUsedMB / snap.heapLimitMB) * 100 : null;

    return (
        <div data-testid="performance-hud" style={{
            position: 'fixed', top: 8, left: 8, zIndex: 100000000,
            background: '#0b0d10',
            border: '1px solid rgba(125,211,252,0.4)', borderRadius: 8,
            padding: '8px 10px', minWidth: 230, maxWidth: 'calc(100vw - 16px)', boxSizing: 'border-box',
            fontFamily: "'JetBrains Mono','Roboto Mono',monospace", fontSize: '0.68rem',
            color: '#fff', userSelect: 'none', pointerEvents: 'auto',
            display: 'flex', flexDirection: 'column', gap: 3, maxHeight: '80dvh', overflowY: 'auto',
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                <strong style={{ letterSpacing: '0.08em', color: '#7dd3fc' }}>PERF</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={() => { perfMonitor.resetPeaks(); resetLogStabilityTelemetry(); logJitterDetector.clear(); }} style={btn}>reset</button>
                    <button onClick={() => setIsVisible(false)} style={btn}>×</button>
                </div>
            </div>

            <Row label="isolated replies / overlaps skipped" value={`${snap.latency.count} / ${snap.latency.skipped}`}/>
            <Row label="input → send last/max (incl bursts)" value={`${fmtMs(snap.latency.dispatch.lastMs)} / ${fmtMs(snap.latency.dispatch.maxMs)}`}/>
            <Row label="last press → send" value={fmtMs(snap.latency.last?.pressToSendMs)}/>
            <Row label="last send → first text" value={fmtMs(snap.latency.last?.sendToTextMs)}/>
            <Row label="last text → log commit" value={fmtMs(snap.latency.last?.textToCommitMs)}/>
            <Row label="last press → log commit" value={fmtMs(snap.latency.last?.pressToCommitMs)}/>
            {snap.ui.work.map(work => <Row key={work.name} label={`JS ${work.name} p95/max`}
                value={`${fmtMs(work.p95Ms)} / ${fmtMs(work.maxMs)}`} warn={work.maxMs > 16}/>)}
            {logStability && <>
                <Row label="log row drift count/max" value={`${logStability.rowDriftCount} / ${logStability.rowDriftMaxPx.toFixed(1)}px`} warn={logStability.rowDriftMaxPx > 4} />
                <Row label="log jitter episodes" value={jitterEpisodes} warn={jitterEpisodes > 0} />
                <Row label="log active anims / btn filters" value={`${logStability.activeAnimations} / ${logStability.filteredButtons}`} warn={logStability.activeAnimations > 0 || logStability.filteredButtons > 0} />
            </>}
            {snap.ui.renders.length ? snap.ui.renders.map(render => <Row key={render.name}
                label={`React ${render.name} p95/max`}
                value={`${fmtMs(render.p95Ms)} / ${fmtMs(render.maxMs)}`} warn={render.maxMs > 16}/>)
                : <Row label="React timings" value="waiting (dev/profiling build)"/>}
            {snap.ui.frameTimingAvailable ? <>
                <Row label="slow browser frames/max" value={`${snap.ui.frameCount} / ${fmtMs(snap.ui.longestFrameMs)}`} warn={snap.ui.longestFrameMs > 100}/>
                <Row label="frame script work max" value={fmtMs(snap.ui.scriptWorkMaxMs)} warn={snap.ui.scriptWorkMaxMs > 50}/>
                <Row label="style/layout/render tail max" value={fmtMs(snap.ui.renderingTailMaxMs)} warn={snap.ui.renderingTailMaxMs > 16}/>
                <Row label="forced layout in scripts max" value={fmtMs(snap.ui.forcedLayoutMaxMs)} warn={snap.ui.forcedLayoutMaxMs > 16}/>
                {snap.ui.slowestScript && <Row label={`slow script: ${snap.ui.slowestScript.slice(0, 28)}`} value={fmtMs(snap.ui.slowestScriptMs)}/>}
            </> : <Row label="browser frame attribution" value="unavailable"/>}
            <Row label="FPS" value={snap.fps} warn={snap.fps > 0 && snap.fps < 30} />
            {fastMap && <>
                <Row label="worker map FPS" value={fastMap.fps} warn={fastMap.fps > 0 && fastMap.fps < 30} />
                <Row label="worker frame interval p95/max" value={`${fmtMs(fastMap.frameIntervalP95Ms)} / ${fmtMs(fastMap.frameIntervalMaxMs)}`} warn={fastMap.frameIntervalP95Ms > 33} />
                <Row label="worker render p95/max" value={`${fmtMs(fastMap.renderP95Ms)} / ${fmtMs(fastMap.renderMaxMs)}`} warn={fastMap.renderP95Ms > 16} />
                <Row label="static mesh build" value={`${fmtMs(fastMap.staticBuildMs)} (${fastMap.mapLoads} loads)`} />
                <Row label="map updates/coalesced" value={`${fastMap.updates} / ${fastMap.coalescedUpdates}`} />
                <Row label="worker rooms" value={fastMap.roomCount} />
            </>}
            <Row label="draw avg/p95" value={`${fmtMs(snap.drawAvgMs)} / ${fmtMs(snap.drawP95Ms)}`} warn={snap.drawP95Ms > 16} />
            <Row label="draw peak" value={fmtMs(snap.peakDrawMs)} warn={snap.peakDrawMs > 33} />
            <Row label="command dispatch to socket p95" value={fmtMs(snap.commandSendP95Ms)} warn={snap.commandSendP95Ms > 16} />
            <Row label="socket backlog bytes" value={snap.socketBufferedBytes} />
            <Row label="text queue wait p95/max" value={`${fmtMs(snap.textQueueP95Ms)} / ${fmtMs(snap.textQueueMaxMs)}`} warn={snap.textQueueP95Ms > 16} />
            <Row label="text processing p95/max" value={`${fmtMs(snap.textProcessingP95Ms)} / ${fmtMs(snap.textProcessingMaxMs)}`} warn={snap.textProcessingP95Ms > 16} />
            <Row label="parser worker avg/max" value={`${fmtMs(snap.parserWorkerAvgMs)} / ${fmtMs(snap.parserWorkerMaxMs)}`} warn={snap.parserWorkerMaxMs > 50} />
            <Row label="parser sync avg/max" value={`${fmtMs(snap.parserSyncAvgMs)} / ${fmtMs(snap.parserSyncMaxMs)}`} warn={snap.parserSyncMaxMs > 50} />
            <Row label="line handlers p95/max" value={`${fmtMs(snap.lineHandlingP95Ms)} / ${fmtMs(snap.lineHandlingMaxMs)}`} warn={snap.lineHandlingMaxMs > 16} />
            <Row label="worst frame gap" value={fmtMs(snap.intervalMaxMs)} warn={snap.intervalMaxMs > 100} />
            <Row label="main-thread long tasks/10s" value={`${snap.longTasks10s} (max ${fmtMs(snap.longTaskMaxMs)})`} warn={snap.longTaskMaxMs > 50} />
            <Row label="cache rebuilds/s" value={snap.rebuildsPerSec} warn={snap.rebuildsPerSec > 4} />
            {snap.rebuildReasons && (
                <Row label="↳ triggers" value={snap.rebuildReasons} />
            )}

            <div style={{ height: 1, background: 'rgba(255,255,255,0.12)', margin: '3px 0' }} />

            <Row label="rebuild peak" value={fmtMs(snap.peakRebuildMs)} warn={snap.peakRebuildMs > 33} />
            {snap.peakRebuild && (
                <Row
                    label="↳ gather/terr/feat"
                    value={`${snap.peakRebuild.gather.toFixed(0)} / ${snap.peakRebuild.terrain.toFixed(0)} / ${snap.peakRebuild.feature.toFixed(0)}ms`}
                />
            )}
            {snap.peakRebuild && (
                <Row label="↳ tiles drawn" value={snap.peakRebuild.tiles} />
            )}
            <Row
                label="↳ wall/icon (last)"
                value={`${fmtMs(snap.lastWallMs)} / ${fmtMs(snap.lastIconMs)}`}
                warn={snap.lastWallMs > 40}
            />
            {snap.lastTerrainSplit && (
                <Row
                    label="↳ terr/local/grid/zone"
                    value={`${snap.lastTerrainSplit.terrains.toFixed(0)} / ${snap.lastTerrainSplit.local.toFixed(0)} / ${snap.lastTerrainSplit.grid.toFixed(0)} / ${snap.lastTerrainSplit.zone.toFixed(0)}ms`}
                    warn={snap.lastTerrainSplit.terrains > 30}
                />
            )}

            <div style={{ height: 1, background: 'rgba(255,255,255,0.12)', margin: '3px 0' }} />

            <Row label="rooms" value={snap.roomCount} />
            <Row label="user log" value={userMsgCount} />
            <Row label="full save" value={`${fmtMs(snap.lastFullSave?.ms)} (${fmtKB(snap.lastFullSave?.bytes)})`} warn={(snap.lastFullSave?.ms ?? 0) > 8} />
            <Row label="full save peak" value={fmtMs(snap.peakFullSaveMs)} warn={snap.peakFullSaveMs > 16} />

            <div style={{ height: 1, background: 'rgba(255,255,255,0.12)', margin: '3px 0' }} />

            {snap.heapUsedMB != null ? (
                <Row
                    label="JS heap"
                    value={`${snap.heapUsedMB.toFixed(0)}MB${heapPct != null ? ` (${heapPct.toFixed(0)}%)` : ''}`}
                    warn={heapPct != null && heapPct > 70}
                />
            ) : (
                <Row label="JS heap" value="n/a (non-Chrome)" />
            )}
        </div>
    );
};

const btn: React.CSSProperties = {
    background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: 4, color: '#ccc', cursor: 'pointer', fontSize: '0.62rem',
    padding: '1px 6px', fontFamily: 'inherit',
};
