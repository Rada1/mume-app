/** @file ObsidianCharacterDock.tsx — Frameless character header links sharing a single inspector panel. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { useObsidianCharacterDock } from '../../hooks/useObsidianCharacterDock';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { ObsidianCharacterView } from '../../types';
import { useActiveCombat, useActiveVitals } from '../../stores/useActiveGameState';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { CommandTreeGearQuickMenu } from './CommandTreeGearQuickMenu';
import { DockedGroupContents } from './MobileGroupControl';
import { AsciiFrame } from '../AsciiFrame';
import { PromptCharacterActions } from './PromptCharacterActions';
import { PromptMovementToggles } from './PromptMovementToggles';
import { PromptVitalsAsciiBars } from './PromptVitalsAsciiBars';
import { PromptConditionGroups } from './PromptConditionGroups';
import { DesktopCombatRoster } from './DesktopCombatRoster';
import { formatCompactProgNumber } from '../../utils/characterProgressUtils';
import { useCharacterSessionProgress } from '../../hooks/useCharacterSessionProgress';
import { beginCharacterInfoRefresh } from '../../utils/characterInfoRefreshTracker';
import './ObsidianCharacterDock.css';
import './RetroCharacterFooter.css';

// --- Character views ---
const rightViews = ['Equipment', 'Inventory', 'Group'] as const;
const captions = { Character: '', Equipment: 'Wielded and worn', Inventory: 'Carried items', Group: '' };

export function ObsidianCharacterDock({ dock, details, controller, tree, onSelect, characterName, characterSubtitle, characterLevel, vitalsSlot, modesSlot, retroTrigger }: {
    dock: ReturnType<typeof useObsidianCharacterDock>;
    details: ReactNode;
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    onSelect: (view: ObsidianCharacterView | null) => void;
    characterName: string;
    characterSubtitle?: string;
    characterLevel?: number | string;
    vitalsSlot?: ReactNode;
    modesSlot?: ReactNode;
    retroTrigger?: HTMLElement | null;
}) {
    const { view, panelId, tabs, focusTab, gearSelections } = dock;
    const { groupMembers } = useActiveCombat();
    const activeVitals = useActiveVitals();
    const characterInfo = activeVitals.characterInfo;
    const gold = characterInfo.gold || 0;
    const [progressView, setProgressView] = useState(0);
    const [characterActionsOpen, setCharacterActionsOpen] = useState(false);
    const isMobile = Boolean(controller.game.viewport?.isMobile);
    const [mobileStatsOpen, setMobileStatsOpen] = useState(false);
    const identityAnchorRef = useRef<HTMLDivElement>(null);
    const longPressTimerRef = useRef<number | null>(null);
    const suppressIdentityClickRef = useRef(false);
    const sessionProgress = useCharacterSessionProgress(
        characterName,
        characterInfo.xp,
        characterInfo.tp,
        characterInfo.tnl,
        characterInfo.tpnl,
    );
    const xpValues = [
        { label: 'XP', value: characterInfo.xp, title: `Total XP: ${(characterInfo.xp ?? 0).toLocaleString()}` },
        { label: 'TNL', value: characterInfo.tnl, title: `XP to next level: ${(characterInfo.tnl ?? 0).toLocaleString()}` },
        { label: 'XP+', value: sessionProgress.sessionXp, title: `XP gained this session: ${(sessionProgress.sessionXp ?? 0).toLocaleString()}` },
    ];
    const tpValues = [
        { label: 'TP', value: characterInfo.tp, title: `Total TP: ${(characterInfo.tp ?? 0).toLocaleString()}` },
        { label: 'TPNL', value: characterInfo.tpnl, title: `TP to next level: ${(characterInfo.tpnl ?? 0).toLocaleString()}` },
        { label: 'TP+', value: sessionProgress.sessionTp, title: `TP gained this session: ${(sessionProgress.sessionTp ?? 0).toLocaleString()}` },
    ];
    const canRefreshCombatStats = controller.game.gameState === 'playing' && !controller.game.isSpectateMode;
    const requestCombatStats = () => {
        if (!canRefreshCombatStats) return;
        controller.game.executeCommand('stat');
    };
    const requestVitalsScore = () => {
        if (!canRefreshCombatStats) return;
        controller.game.executeCommand('score');
    };
    const requestGold = () => {
        if (!canRefreshCombatStats) return;
        beginCharacterInfoRefresh(['gold']);
        controller.game.executeCommand('info %g');
    };
    const clearIdentityLongPress = () => {
        if (longPressTimerRef.current !== null) {
            window.clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    };
    const openCharacterActions = () => {
        clearIdentityLongPress();
        suppressIdentityClickRef.current = true;
        setCharacterActionsOpen(true);
    };
    const runCharacterAction = (command: string) => {
        setCharacterActionsOpen(false);
        controller.game.executeCommand(command);
    };
    useEffect(() => {
        if (!characterActionsOpen) return;
        const dismissOutside = (event: PointerEvent) => {
            if (!identityAnchorRef.current?.contains(event.target as Node)) setCharacterActionsOpen(false);
        };
        document.addEventListener('pointerdown', dismissOutside);
        return () => document.removeEventListener('pointerdown', dismissOutside);
    }, [characterActionsOpen]);
    useEffect(() => () => clearIdentityLongPress(), []);
    const combined = Boolean(modesSlot);
    const retro = useSettingsStore(state => state.isRetroMode);
    const showRetroStatus = useSettingsStore(state => state.retroShowCharacterStatus);
    const groupCount = groupMembers?.length ?? 0;
    const identityLabel = combined && characterSubtitle ? characterSubtitle : characterName;
    const expanded = combined ? showRetroStatus : true;
    const close = () => { focusTab(); onSelect(null); };
    const viewsNav = <nav ref={tabs} className={combined ? 'desktop-command-views-nav' : 'obsidian-character-tabs'} aria-label="Character views">
        {rightViews.map(label => <button key={label} type="button" data-character-view={label}
            aria-controls={panelId} aria-expanded={view === label} disabled={label === 'Group' && controller.game.isSpectateMode}
            onClick={() => onSelect(view === label ? null : label)}>
            <span>{label}</span>
            {label === 'Group' && <small className="obsidian-group-count" data-has-members={groupCount > 0 ? 'true' : undefined}>{groupCount}</small>}
        </button>)}
    </nav>;
    return <div className={combined ? 'retro-character-dock-inner retro-character-status' : undefined} data-combat-active={combined && !isMobile && activeVitals.inCombat ? 'true' : undefined} onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented || !view) return;
        event.preventDefault();
        close();
    }}>
        {retro && !modesSlot && <AsciiFrame title="STATUS" />}
        <div id={combined ? `${panelId}-footer` : undefined} className={combined ? "retro-character-footer-controls" : undefined}>
        {!combined && <div className="obsidian-character-top-row">
            <button type="button" className="obsidian-character-identity-btn" data-character-view="Character"
                aria-controls={panelId} aria-expanded={view === 'Character'}
                onClick={() => onSelect(view === 'Character' ? null : 'Character')}>
                <strong title={characterSubtitle ? `${characterName} — ${characterSubtitle}` : characterName}>{identityLabel}</strong>
                <span>Lv.{characterLevel || '—'}</span>
            </button>
            {viewsNav}
        </div>}
        {expanded && vitalsSlot}
        {combined && (
            <div className="retro-combat-actions-row">
                {expanded && (
                    <div className="retro-character-overview">
                    <div className="retro-character-identity-anchor" ref={identityAnchorRef}>
                        <button type="button" className="retro-character-identity retro-character-info-action"
                            aria-label={`Character info: ${characterName}${characterSubtitle ? `, ${characterSubtitle}` : ''}${characterLevel != null ? `, level ${characterLevel}` : ''}`}
                            aria-haspopup="menu"
                            aria-expanded={characterActionsOpen}
                            disabled={!canRefreshCombatStats}
                            title="Tap for info; long press for character commands"
                            onPointerDown={() => {
                                if (!canRefreshCombatStats) return;
                                suppressIdentityClickRef.current = false;
                                clearIdentityLongPress();
                                longPressTimerRef.current = window.setTimeout(openCharacterActions, 500);
                            }}
                            onPointerUp={clearIdentityLongPress}
                            onPointerCancel={clearIdentityLongPress}
                            onPointerLeave={clearIdentityLongPress}
                            onContextMenu={event => {
                                event.preventDefault();
                                openCharacterActions();
                            }}
                            onClick={() => {
                                if (suppressIdentityClickRef.current) {
                                    suppressIdentityClickRef.current = false;
                                    return;
                                }
                                if (isMobile) {
                                    setMobileStatsOpen(prev => !prev);
                                    return;
                                }
                                controller.game.executeCommand('info');
                            }}>
                            <strong>{characterName}</strong>
                            {characterLevel != null && isMobile && <small className="mobile-level-badge">Lv.{characterLevel}</small>}
                            {isMobile && <span className="mobile-stats-chevron" aria-hidden="true">{mobileStatsOpen ? '▴' : '▾'}</span>}
                            {characterSubtitle && (!isMobile || mobileStatsOpen) && <span>{characterSubtitle}</span>}
                            {characterLevel != null && !isMobile && <small>Lv. {characterLevel}</small>}
                        </button>
                        <PromptConditionGroups />
                        {characterActionsOpen && <div className="retro-character-actions-popover" role="menu" aria-label="Character commands">
                            {[
                                ['commands', 'commands'],
                                ['history', 'history'],
                                ['practice', 'practice'],
                                ['achievement', 'achievements'],
                                ['quest', 'quests'],
                            ].map(([command, label]) => (
                                <button key={command} type="button" role="menuitem" onClick={() => runCharacterAction(command)}>{label}</button>
                            ))}
                        </div>}
                    </div>
                    <div className="retro-vitals-score-row">
                        <PromptVitalsAsciiBars />
                        {!isMobile && (
                            <button type="button" className="retro-score-command" disabled={!canRefreshCombatStats} title="Run score and refresh health, mana and movement" onClick={requestVitalsScore}>score</button>
                        )}
                    </div>
                    {(!isMobile || mobileStatsOpen) && <div className="retro-character-section">
                    <div className="retro-combat-stats-line" role="group" aria-label="Combat stats">
                        {[
                            ['OB', activeVitals.ob],
                            ['PB', activeVitals.pb],
                            ['DB', activeVitals.db],
                            ['Armor', activeVitals.armour],
                        ].map(([label, value]) => (
                            <span className="retro-combat-stat-value"
                                key={String(label)}
                            >
                                <span>{label}:</span>
                                <strong>{value ?? '—'}</strong>
                            </span>
                        ))}
                        <button type="button" className="retro-progression-stat"
                            disabled={!canRefreshCombatStats}
                            title="Show gold collection in the log"
                            onClick={requestGold}>
                            <span>G:</span><strong>{formatCompactProgNumber(gold)}</strong>
                        </button>
                        <button type="button" className="retro-progression-toggle-line"
                            title={`${xpValues[progressView].title}; ${tpValues[progressView].title}. Tap to cycle both.`}
                            aria-label={`XP ${xpValues[progressView].title}; TP ${tpValues[progressView].title}. Tap to cycle both.`}
                            onClick={() => setProgressView(current => (current + 1) % xpValues.length)}>
                            {[xpValues[progressView], tpValues[progressView]].map(entry => (
                                <span key={entry.label} className="retro-progression-stat">
                                    <span>{entry.label}:</span>
                                    <strong>{formatCompactProgNumber(entry.value)}</strong>
                                </span>
                            ))}
                        </button>
                    </div>
                    {!isMobile && <button type="button" className="retro-stat-command" disabled={!canRefreshCombatStats} title="Run stat and refresh combat values" onClick={requestCombatStats}>stat</button>}
                    </div>}
                    </div>
                )}
                <div id="desktop-room-actions-slot" className="desktop-room-actions-slot" />
            </div>
        )}
        {combined ? (
            <>
                {expanded && modesSlot}
                <div className="retro-status-actions-row">
                    {modesSlot && <PromptCharacterActions controller={controller} />}
                    <div className="retro-status-actions-right">
                        {viewsNav}
                    </div>
                </div>
            </>
        ) : modesSlot}
        {combined && expanded && !isMobile && controller.game.gameState === 'playing' && <DesktopCombatRoster characterName={characterName} />}
        <div id="mobile-group-inline-slot" />
        <section id={panelId} className="obsidian-character-panel" aria-labelledby={`${panelId}-title`} hidden={!view}>
            {view && <>
                <header className="obsidian-character-panel-heading">
                    <div><strong id={`${panelId}-title`}>{view}</strong>{captions[view] && <small>{captions[view]}</small>}</div>
                    <button type="button" aria-label="Close character panel" onClick={close}><X size={16} aria-hidden="true" /></button>
                </header>
                <div className="obsidian-character-panel-body">
                    {view === 'Character' && details}
                    {view === 'Group' && <DockedGroupContents onClose={close} />}
                    {(view === 'Equipment' || view === 'Inventory') && <CommandTreeGearQuickMenu key={view} kind={view}
                        controller={controller} tree={tree} docked rememberedTargetId={gearSelections.current[view]}
                        onSelect={entry => { gearSelections.current[view] = entry.id; }} />}
                </div>
            </>}
        </section>
        </div>
    </div>;
}
