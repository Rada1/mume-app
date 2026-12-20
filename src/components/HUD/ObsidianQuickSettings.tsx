/** @file ObsidianQuickSettings.tsx — Frameless, exception-highlighted state controls below the desktop Obsidian character dock. */
import React, { useEffect, useRef, useState } from 'react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { terminalPostureCommand, useObsidianQuickSettings } from '../../hooks/useObsidianQuickSettings';
import { getObsidianStateTone } from '../../utils/obsidianStateTone';
import { CommandTreeAction } from './CommandTreeAction';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVitalsStore } from '../../stores/useVitalsStore';
import { usePendingMoodStore } from '../../stores/usePendingMoodStore';
import { AsciiFrame } from '../AsciiFrame';
import { PromptMovementToggles } from './PromptMovementToggles';
import { PromptConditionGroups } from './PromptConditionGroups';
import './TerminalStatGrid.css';

const WIMPY_PERCENTS = [0, 10, 25, 50, 75, 100];
const WIMPY_FALLBACK_HP = [0, 10, 20, 30, 50, 75, 100];
const POSITION_LABELS: Record<string, string> = { standing: 'stand', sitting: 'sit', sleeping: 'sleep', resting: 'rest', fighting: 'fight', riding: 'stand', mounted: 'stand' };
const LANDSCAPE_STATE_VALUES: Record<string, Record<string, string>> = {
    Position: { standing: 'stand', sitting: 'sit', sleeping: 'sleep', resting: 'rest', fighting: 'fight', riding: 'stand', mounted: 'stand' },
    Mood: { aggressive: 'aggro', wimpy: 'wimpy' },
    'Cast Speed': { normal: 'norm', quick: 'quick' },
    Alertness: { normal: 'norm', paranoid: 'para', vigilant: 'vigil', attentive: 'attn', careful: 'care' },
};
const STATE_TOGGLES: Record<string, { primary: string; primaryCmd: string; secondaryCmd: string }> = {
    Position: { primary: 'standing', primaryCmd: 'stand', secondaryCmd: 'sleep' },
    'Cast Speed': { primary: 'normal', primaryCmd: 'change spell normal', secondaryCmd: 'change spell quick' },
    Mood: { primary: 'aggressive', primaryCmd: 'change mood aggressive', secondaryCmd: 'change mood wimpy' },
    Alertness: { primary: 'paranoid', primaryCmd: 'change alertness paranoid', secondaryCmd: 'change alertness normal' },
};

// --- Quick settings ---
export function ObsidianQuickSettings({ controller, tree, stance, embedded = false }: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    stance: string | undefined;
    embedded?: boolean;
}) {
    const { game } = controller;
    const retro = useSettingsStore(state => state.isRetroMode);
    const wimpy = useVitalsStore(state => state.wimpy);
    const maxHp = useVitalsStore(state => state.gmcpVitals.maxHp);
    const pendingMood = usePendingMoodStore(state => state.pendingMood);
    const activePendingMood = !game.isSpectateMode && pendingMood && pendingMood !== (game.mood || '').toLowerCase()
        ? pendingMood
        : null;
    useEffect(() => {
        if (!game.inCombat && pendingMood) {
            usePendingMoodStore.getState().clearPendingMood();
        }
    }, [game.inCombat, pendingMood]);
    const [wimpyDraft, setWimpyDraft] = useState('');
    const [hoveredOptionEl, setHoveredOptionEl] = useState<HTMLButtonElement | null>(null);
    const stripRef = useRef<HTMLDivElement | null>(null);
    const dragScrollRef = useRef<{ cleanup: (() => void) | null; suppressClickUntil: number }>({ cleanup: null, suppressClickUntil: 0 });
    const holdRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; cleanup: (() => void) | null; suppressClickUntil: number }>({ timer: null, cleanup: null, suppressClickUntil: 0 });
    useEffect(() => () => {
        if (holdRef.current.timer) clearTimeout(holdRef.current.timer);
        holdRef.current.cleanup?.();
        dragScrollRef.current.cleanup?.();
    }, []);
    const startStripDragScroll = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        const el = stripRef.current;
        if (!el || el.scrollWidth <= el.clientWidth) return;
        dragScrollRef.current.cleanup?.();
        const pointerId = event.pointerId;
        const isMouse = event.pointerType === 'mouse';
        const startX = event.clientX;
        const startScrollLeft = el.scrollLeft;
        let didDrag = false;
        const onMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId) return;
            const dx = moveEvent.clientX - startX;
            if (!didDrag && Math.abs(dx) > 6) didDrag = true;
            if (didDrag && isMouse) el.scrollLeft = startScrollLeft - dx;
        };
        const cleanup = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onEnd);
            window.removeEventListener('pointercancel', onEnd);
            dragScrollRef.current.cleanup = null;
        };
        const onEnd = (endEvent: PointerEvent) => {
            if (endEvent.pointerId !== pointerId) return;
            if (didDrag) dragScrollRef.current.suppressClickUntil = Date.now() + 400;
            cleanup();
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
        dragScrollRef.current.cleanup = cleanup;
    };
    const startStateHold = (key: string, event: React.PointerEvent<HTMLButtonElement>, onBeforeOpen?: () => void) => {
        if (event.button !== 0 || (game.isSpectateMode && !embedded)) return;
        const button = event.currentTarget;
        const pointerId = event.pointerId;
        const startX = event.clientX;
        const startY = event.clientY;
        if (holdRef.current.timer) clearTimeout(holdRef.current.timer);
        holdRef.current.cleanup?.();
        let holding = false;
        let lastHovered: HTMLButtonElement | null = null;
        const onMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId) return;
            if (!holding) {
                if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 6) cleanup();
                return;
            }
            const hit = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)?.closest<HTMLButtonElement>('.retro-tui-option:not(:disabled)') || null;
            if (hit !== lastHovered) {
                lastHovered?.classList.remove('is-hovered');
                hit?.classList.add('is-hovered');
                lastHovered = hit;
                setHoveredOptionEl(hit);
                if (hit) game.triggerHaptic(10);
            }
        };
        const cleanup = () => {
            if (holdRef.current.timer) { clearTimeout(holdRef.current.timer); holdRef.current.timer = null; }
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onEnd);
            window.removeEventListener('pointercancel', onEnd);
            lastHovered?.classList.remove('is-hovered');
            lastHovered = null;
            setHoveredOptionEl(null);
            holdRef.current.cleanup = null;
        };
        const onEnd = (endEvent: PointerEvent) => {
            if (endEvent.pointerId !== pointerId) return;
            const picked = holding && endEvent.type !== 'pointercancel'
                ? (document.elementFromPoint(endEvent.clientX, endEvent.clientY)?.closest<HTMLButtonElement>('.retro-tui-option:not(:disabled)') || lastHovered)
                : null;
            const wasHolding = holding;
            cleanup();
            if (wasHolding) {
                holdRef.current.suppressClickUntil = Date.now() + 400;
                if (picked) picked.click();
            }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
        holdRef.current.cleanup = cleanup;
        holdRef.current.timer = setTimeout(() => {
            holdRef.current.timer = null;
            holding = true;
            onBeforeOpen?.();
            open(key, button, false);
            game.triggerHaptic(15);
        }, 220);
    };
    void hoveredOptionEl;
    const tutorialCommand = useTutorialHintCommand();
    const isMobileLandscape = Boolean(game.viewport?.isMobile && game.viewport?.isLandscape);
    const { menuRef, menuId, position, close, open } = useObsidianQuickSettings(tree.quick, tree.setQuick, isMobileLandscape);
    const wimpyOptions = maxHp > 0
        ? WIMPY_PERCENTS.map(pct => {
            const value = Math.round((maxHp * pct) / 100);
            return { value, label: pct === 0 ? '0% (off)' : `${pct}% (${value})` };
        })
        : WIMPY_FALLBACK_HP.map(value => ({ value, label: value === 0 ? '0 (off)' : String(value) }));
    const baseControls = [
        ['Position', isMobileLandscape ? 'P' : game.viewport?.isMobile ? 'Pos' : 'Position', stance],
        ['Mood', isMobileLandscape ? 'M' : 'Mood', game.mood],
        ['Cast Speed', isMobileLandscape ? 'C' : 'Cast', game.spellSpeed],
        ['Alertness', isMobileLandscape ? 'A' : 'Alert', game.alertness],
    ] as const;
    const terminalGrid = embedded && (retro || game.viewport?.isMobile);
    const controls = game.viewport?.isMobile && !terminalGrid ? [...baseControls].reverse() : baseControls;
    const wimpyControl = ['Wimpy', 'Wimpy', String(wimpy ?? 0)] as const;
    const applyWimpy = (value: number) => {
        game.triggerHaptic(20);
        const clamped = Math.max(0, Math.floor(value));
        executeCommandPanelInput(game, `change wimpy ${clamped}`);
        close(true);
    };
    return <div ref={stripRef} className="obsidian-quick-settings" data-terminal-grid={terminalGrid || undefined} role="group" aria-label="Quick settings"
        onPointerDown={startStripDragScroll}
        onClickCapture={event => {
            if (Date.now() < dragScrollRef.current.suppressClickUntil) {
                event.preventDefault();
                event.stopPropagation();
            }
        }}
        onKeyDown={event => {
        if (event.key !== 'Escape' || !tree.quick) return;
        event.preventDefault();
        close(true);
    }}>
        {retro && !embedded && <AsciiFrame title="MODES" />}
        <div className="obsidian-quick-settings-row obsidian-quick-settings-state-row">
            {controls.map(([key, label, value]) => {
                const tone = getObsidianStateTone(key, value);
                const fullValue = key === 'Position' && value ? POSITION_LABELS[value.toLowerCase()] || value : value || '-';
                const compactValue = isMobileLandscape
                    ? LANDSCAPE_STATE_VALUES[key]?.[String(value || '').toLowerCase()] || fullValue
                    : fullValue;
                const isMood = key === 'Mood';
                const moodPending = isMood ? activePendingMood : null;
                const compactPending = moodPending
                    ? (isMobileLandscape ? LANDSCAPE_STATE_VALUES.Mood?.[moodPending] || moodPending : moodPending)
                    : null;
                return <button key={key} type="button" disabled={game.isSpectateMode && !embedded}
                    data-state-key={key}
                    data-pending-mood={moodPending || undefined}
                    data-tutorial-highlight={!game.isSpectateMode && key === 'Position' && tree.quick !== key && (tutorialCommand === 'rest' || tutorialCommand === 'stand') || undefined}
                    data-tone={tone || undefined}
                    aria-busy={Boolean(moodPending) || undefined}
                    aria-expanded={tree.quick === key} aria-controls={tree.quick === key ? menuId : undefined}
                    title={`${label}: ${fullValue}${moodPending ? ` → switching to ${moodPending}` : ''}${game.isSpectateMode ? ' (spectating)' : ''}`}
                    onPointerDown={event => startStateHold(key, event)}
                    onClick={event => {
                        if (Date.now() < holdRef.current.suppressClickUntil) { event.preventDefault(); return; }
                        game.triggerHaptic(20);
                        if (tree.quick === key) { close(); return; }
                        const toggleSpec = STATE_TOGGLES[key];
                        if (toggleSpec && !game.isSpectateMode) {
                            const basis = isMood ? (moodPending || value) : value;
                            const isPrimary = (basis || '').trim().toLowerCase() === toggleSpec.primary;
                            const nextCmd = isPrimary ? toggleSpec.secondaryCmd : toggleSpec.primaryCmd;
                            if (terminalGrid && key === 'Position') return executeCommandPanelInput(game, terminalPostureCommand(stance));
                            if (key === 'Position' && !isPrimary && (stance || '').toLowerCase() === 'sleeping') {
                                executeCommandPanelInput(game, 'wake');
                            }
                            if (isMood) {
                                const targetMood = nextCmd.trim().toLowerCase().split(/\s+/).at(-1) || '';
                                if (game.inCombat && targetMood !== (game.mood || '').toLowerCase()) {
                                    usePendingMoodStore.getState().setPendingMood(targetMood);
                                } else {
                                    usePendingMoodStore.getState().clearPendingMood();
                                }
                            }
                            executeCommandPanelInput(game, nextCmd);
                            return;
                        }
                        open(key, event.currentTarget);
                    }}>
                    <span>{label}</span>
                    <strong>{tone && <i className="obsidian-state-dot" aria-hidden="true" />}<span className="obsidian-state-value">{compactValue}</span>{compactPending && <span className="obsidian-state-pending" aria-hidden="true">→{compactPending}</span>}</strong>
                </button>;
            })}
        </div>
        <div className="obsidian-quick-settings-row obsidian-quick-settings-movement-row">
            <PromptMovementToggles controller={controller} inline />
            {(() => {
                const [key, defaultLabel, value] = wimpyControl;
                const label = isMobileLandscape ? 'Wmpy' : defaultLabel;
                const tone = getObsidianStateTone(key, value);
                return <button key={key} type="button" disabled={game.isSpectateMode && !embedded}
                    data-state-key={key}
                    data-tone={tone || undefined}
                    aria-expanded={tree.quick === key} aria-controls={tree.quick === key ? menuId : undefined}
                    title={`Wimpy: ${value || '—'}${game.isSpectateMode ? ' (spectating)' : ''}`}
                    aria-label={`Wimpy: ${value || '—'}`}
                    onPointerDown={event => startStateHold(key, event, () => setWimpyDraft(String(wimpy ?? 0)))}
                    onClick={event => {
                        if (Date.now() < holdRef.current.suppressClickUntil) { event.preventDefault(); return; }
                        game.triggerHaptic(20);
                        if (tree.quick === key) close();
                        else {
                            setWimpyDraft(String(wimpy ?? 0));
                            open(key, event.currentTarget);
                        }
                    }}>
                    <span>{label}</span>
                    <strong>{tone && <i className="obsidian-state-dot" aria-hidden="true" />}{value || '—'}</strong>
                </button>;
            })()}
        </div>
        {!embedded && <PromptConditionGroups />}
        {tree.quick && (embedded || retro) ? (
            <section
                key={tree.quick}
                id={menuId}
                ref={menuRef}
                popover="manual"
                tabIndex={-1}
                className="retro-tui-popover"
                style={position}
                aria-label={`${tree.quick} choices`}
            >
                <div className="retro-tui-popover-header" aria-hidden="true">
                    ┌─ {tree.quick.toUpperCase()} ─┐
                </div>
                {game.isSpectateMode && <small className="obsidian-setting-readonly">Read-only</small>}
                {tree.quick === 'Wimpy' ? (
                    <div className="retro-tui-popover-list">
                        {wimpyOptions.map(option => (
                            <button
                                key={option.label}
                                type="button"
                                disabled={game.isSpectateMode}
                                className={`retro-tui-option${wimpy === option.value ? ' is-selected' : ''}`}
                                onClick={() => applyWimpy(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                        {!game.isSpectateMode && (
                            <form
                                style={{ display: 'flex', gap: 4, padding: '4px 6px' }}
                                onSubmit={event => {
                                    event.preventDefault();
                                    const parsed = Number.parseInt(wimpyDraft.trim(), 10);
                                    if (!Number.isNaN(parsed)) applyWimpy(parsed);
                                }}
                            >
                                <input
                                    type="number"
                                    min={0}
                                    inputMode="numeric"
                                    value={wimpyDraft}
                                    onChange={event => setWimpyDraft(event.target.value)}
                                    aria-label="Custom wimpy threshold"
                                    style={{ width: 56, padding: '2px 4px', background: 'var(--retro-bg, #080807)', color: 'inherit', border: '1px solid var(--retro-palette-edge, #444)', font: 'inherit' }}
                                />
                                <button type="submit" className="retro-tui-option" style={{ padding: '2px 8px' }}>Set</button>
                            </form>
                        )}
                    </div>
                ) : (
                <div className="retro-tui-popover-list">
                    {(tree.quick === 'Mood' ? [...tree.quickButtons].reverse() : tree.quickButtons).map(button => {
                        const selected = button.id === tree.selectedQuickButtonId;
                        const cmdLower = button.command.trim().toLowerCase();
                        const optionValue = cmdLower.split(/\s+/).at(-1) || '';
                        const isQueuedMood = tree.quick === 'Mood' && Boolean(activePendingMood) && optionValue === activePendingMood;
                        const isSleeping = tree.quick === 'Position' && (stance || '').toLowerCase() === 'sleeping';
                        const isBlocked = isSleeping && ['stand', 'sit', 'rest'].includes(cmdLower);
                        const label = controller.isBerserkConfirmationPending && button.id === 'command-state-mood-berserk'
                            ? 'Confirm Berserk'
                            : isQueuedMood ? `${button.label} …` : button.label;
                        return game.isSpectateMode ? (
                            <div key={button.id} className="retro-tui-option is-readonly">{label}</div>
                        ) : (
                            <button
                                key={button.id}
                                type="button"
                                disabled={isBlocked}
                                className={`retro-tui-option${selected ? ' is-selected' : ''}${isQueuedMood ? ' is-pending' : ''}${isBlocked ? ' is-disabled' : ''}`}
                                style={isBlocked ? { opacity: 0.35, cursor: 'not-allowed' } : undefined}
                                title={isBlocked ? 'Wake up first' : undefined}
                                onClick={() => {
                                    if (isBlocked) return;
                                    game.triggerHaptic(20);
                                    const wasBerserkPending = controller.isBerserkConfirmationPending;
                                    controller.handleSelfStateButton(button);
                                    if (button.id === 'command-state-mood-berserk' && !wasBerserkPending && game.mood?.toLowerCase() !== 'berserk') return;
                                    close(true);
                                }}
                            >
                                {label}
                            </button>
                        );
                    })}
                </div>
                )}
            </section>
        ) : tree.quick ? (
            <section key={tree.quick} id={menuId} ref={menuRef} popover="manual" tabIndex={-1}
                className="command-tree-quick-options obsidian-setting-panel" style={position} aria-label={`${tree.quick} choices`}>
                {game.isSpectateMode && <small className="obsidian-setting-readonly">Read-only while spectating</small>}
                {tree.quick === 'Wimpy' ? (
                    <div className="command-tree-wimpy-options">
                        {wimpyOptions.map(option => (
                            <button key={option.label} type="button" disabled={game.isSpectateMode} className="command-tree-row" onClick={() => applyWimpy(option.value)}>
                                <span className="command-tree-row-label">{option.label}</span>
                            </button>
                        ))}
                    </div>
                ) : (tree.quick === 'Mood' ? [...tree.quickButtons].reverse() : tree.quickButtons).map(button => game.isSpectateMode ? (
                    <div key={button.id} className="command-tree-row">
                        <span className="command-tree-row-label">{button.label}</span>
                    </div>
                ) : <div key={button.id} onClick={event => {
                    if (event.defaultPrevented) return;
                    game.triggerHaptic(20);
                    if (button.id === 'command-state-mood-berserk' && !controller.isBerserkConfirmationPending && game.mood?.toLowerCase() !== 'berserk') return;
                    close(true);
                }}><CommandTreeAction controller={controller} button={button} selected={button.id === tree.selectedQuickButtonId} /></div>)}
            </section>
        ) : null}
    </div>;
}
