/** @file ObsidianQuickSettings.tsx — Frameless, exception-highlighted state controls below the desktop Obsidian character dock. */
import React, { useEffect, useRef, useState } from 'react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useObsidianQuickSettings } from '../../hooks/useObsidianQuickSettings';
import { getObsidianStateTone } from '../../utils/obsidianStateTone';
import { CommandTreeAction } from './CommandTreeAction';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVitalsStore } from '../../stores/useVitalsStore';
import { useActiveVitals } from '../../stores/useActiveGameState';
import { AsciiFrame } from '../AsciiFrame';
import { PromptMovementToggles } from './PromptMovementToggles';
import { PromptConditionGroups } from './PromptConditionGroups';

const WIMPY_PERCENTS = [0, 10, 25, 50, 75, 100];
const WIMPY_FALLBACK_HP = [0, 10, 20, 30, 50, 75, 100];
const POSITION_LABELS: Record<string, string> = { standing: 'stand', sitting: 'sit', sleeping: 'sleep', resting: 'rest', fighting: 'fight', riding: 'stand', mounted: 'stand' };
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
    const activeVitals = useActiveVitals();
    const wimpy = useVitalsStore(state => state.stats?.wimpy ?? state.wimpy);
    const maxHp = useVitalsStore(state => state.gmcpVitals.maxHp);
    const [wimpyDraft, setWimpyDraft] = useState('');
    const [hoveredOptionEl, setHoveredOptionEl] = useState<HTMLButtonElement | null>(null);
    const holdRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; cleanup: (() => void) | null; suppressClickUntil: number }>({ timer: null, cleanup: null, suppressClickUntil: 0 });
    useEffect(() => () => {
        if (holdRef.current.timer) clearTimeout(holdRef.current.timer);
        holdRef.current.cleanup?.();
    }, []);
    const startStateHold = (key: string, event: React.PointerEvent<HTMLButtonElement>, onBeforeOpen?: () => void) => {
        if (event.button !== 0 || (game.isSpectateMode && !embedded)) return;
        const button = event.currentTarget;
        const pointerId = event.pointerId;
        if (holdRef.current.timer) clearTimeout(holdRef.current.timer);
        holdRef.current.cleanup?.();
        let holding = false;
        let lastHovered: HTMLButtonElement | null = null;
        const onMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId || !holding) return;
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
    const { menuRef, menuId, position, close, open } = useObsidianQuickSettings(tree.quick, tree.setQuick);
    const wimpyOptions = maxHp > 0
        ? WIMPY_PERCENTS.map(pct => {
            const value = Math.round((maxHp * pct) / 100);
            return { value, label: pct === 0 ? '0% (off)' : `${pct}% (${value})` };
        })
        : WIMPY_FALLBACK_HP.map(value => ({ value, label: value === 0 ? '0 (off)' : String(value) }));
    const isMobileLandscape = Boolean(game.viewport?.isMobile && game.viewport?.isLandscape && !embedded);
    const baseControls = [
        ['Position', isMobileLandscape ? 'P' : game.viewport?.isMobile ? 'Pos' : 'Position', stance],
        ['Mood', isMobileLandscape ? 'M' : 'Mood', game.mood],
        ['Cast Speed', isMobileLandscape ? 'C' : 'Cast', game.spellSpeed],
        ['Alertness', isMobileLandscape ? 'A' : 'Alert', game.alertness],
    ] as const;
    const controls = game.viewport?.isMobile ? [...baseControls].reverse() : baseControls;
    const wimpyControl = ['Wimpy', 'Wimpy', String(wimpy ?? 0)] as const;
    const applyWimpy = (value: number) => {
        game.triggerHaptic(20);
        const clamped = Math.max(0, Math.floor(value));
        executeCommandPanelInput(game, `change wimpy ${clamped}`);
        close(true);
    };
    return <div className="obsidian-quick-settings" role="group" aria-label="Quick settings" onKeyDown={event => {
        if (event.key !== 'Escape' || !tree.quick) return;
        event.preventDefault();
        close(true);
    }}>
        {retro && !embedded && <AsciiFrame title="MODES" />}
        <div className="obsidian-quick-settings-row obsidian-quick-settings-state-row">
            {controls.map(([key, label, value]) => {
                const tone = getObsidianStateTone(key, value);
                return <button key={key} type="button" disabled={game.isSpectateMode && !embedded}
                    data-tutorial-highlight={!game.isSpectateMode && key === 'Position' && tree.quick !== key && (tutorialCommand === 'rest' || tutorialCommand === 'stand') || undefined}
                    data-tone={tone || undefined}
                    aria-expanded={tree.quick === key} aria-controls={tree.quick === key ? menuId : undefined}
                    title={`${label}: ${key === 'Position' && value ? POSITION_LABELS[value.toLowerCase()] || value : value || '-'}${game.isSpectateMode ? ' (spectating)' : ''}`}
                    onPointerDown={event => startStateHold(key, event)}
                    onClick={event => {
                        if (Date.now() < holdRef.current.suppressClickUntil) { event.preventDefault(); return; }
                        game.triggerHaptic(20);
                        if (tree.quick === key) { close(); return; }
                        const toggleSpec = STATE_TOGGLES[key];
                        if (toggleSpec && !game.isSpectateMode) {
                            const isPrimary = (value || '').trim().toLowerCase() === toggleSpec.primary;
                            if (key === 'Position' && !isPrimary && (stance || '').toLowerCase() === 'sleeping') {
                                executeCommandPanelInput(game, 'wake');
                            }
                            executeCommandPanelInput(game, isPrimary ? toggleSpec.secondaryCmd : toggleSpec.primaryCmd);
                            return;
                        }
                        open(key, event.currentTarget);
                    }}>
                    <span>{label}</span>
                    <strong>{tone && <i className="obsidian-state-dot" aria-hidden="true" />}<span className="obsidian-state-value">{key === 'Position' && value ? POSITION_LABELS[value.toLowerCase()] || value : value || '-'}</span></strong>
                </button>;
            })}
        </div>
        <div className="obsidian-quick-settings-row obsidian-quick-settings-movement-row">
            <PromptMovementToggles controller={controller} inline />
            {(() => {
                const [key, label, value] = wimpyControl;
                const tone = getObsidianStateTone(key, value);
                return <button key={key} type="button" disabled={game.isSpectateMode && !embedded}
                    data-tone={tone || undefined}
                    aria-expanded={tree.quick === key} aria-controls={tree.quick === key ? menuId : undefined}
                    title={`${label}: ${value || '—'}${game.isSpectateMode ? ' (spectating)' : ''}`}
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
        <PromptConditionGroups gmcpAffects={activeVitals.gmcpAffects} isRiding={activeVitals.isRiding || ['riding', 'mounted'].includes(activeVitals.position.toLowerCase())} />
        {tree.quick && retro ? (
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
                        const isSleeping = tree.quick === 'Position' && (stance || '').toLowerCase() === 'sleeping';
                        const isBlocked = isSleeping && ['stand', 'sit', 'rest'].includes(cmdLower);
                        const label = controller.isBerserkConfirmationPending && button.id === 'command-state-mood-berserk'
                            ? 'Confirm Berserk'
                            : button.label;
                        return game.isSpectateMode ? (
                            <div key={button.id} className="retro-tui-option is-readonly">{label}</div>
                        ) : (
                            <button
                                key={button.id}
                                type="button"
                                disabled={isBlocked}
                                className={`retro-tui-option${selected ? ' is-selected' : ''}${isBlocked ? ' is-disabled' : ''}`}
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
