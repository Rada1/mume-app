/** @file DesktopTerminalDeck.tsx - Desktop contextual command deck using the shared terminal families. */
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { useMobileTerminalDeck, type MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import { useDesktopTerminalDeckPosition } from '../../hooks/useDesktopTerminalDeckPosition';
import { formatSuggestedCmdSubtitle, type SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { CORE_SUGGESTED_TILE_KEYS } from '../../utils/mobileTerminalFixedTiles';
import { getTerminalCommandShortLabel, getTerminalVerbGroups, getTerminalCommandClassTag, type TerminalClassTag } from '../../utils/mobileTerminalDeck';
import { isMobileCommandTargetless } from '../../utils/mobileCommandTiles';
import { createButton } from '../../utils/buttonFactory';
import { MobileTerminalDeckPicker } from './MobileTerminalDeckPicker';
import { MobilePeoplePopover } from './MobilePeoplePopover';
import { MobileChatPopover } from './MobileChatPopover';
import { DesktopCommandBar } from './DesktopCommandBar';
import { useDesktopPinnedCommandsStore } from '../../stores/useDesktopPinnedCommandsStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import { useUIStore } from '../../stores/useUIStore';
import { isCatalogInlineMenu, isInlineActionPopover } from '../../utils/popoverPanelUtils';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { usePanelData } from '../../hooks/usePanelData';
import { usePredictionTransitions } from '../../hooks/usePredictionTransitions';
import { getPredictionCommandColor } from '../../utils/predictionCommandColor';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { getMovementPadSwipeCommand } from '../../utils/movementPadSwipeCommands';
import { getMobileTileTargetToken } from '../../utils/mobileTileTargetToken';
import { useDesktopTerminalSelection } from '../../hooks/useDesktopTerminalSelection';
import type { SwipeDirection } from '../../types';
import './DesktopTerminalDeck.css';
import './DesktopTerminalLayout.css';

const LOOK = createButton({ id: 'desktop-view-look', label: 'Look', command: 'look', setId: 'Observation' });
type DeckTile = MobileTerminalTile | SuggestedTerminalTile;
const primaryFor = (tile: DeckTile) => 'suggestedCommand' in tile ? tile.suggestedCommand
    : tile.commands.find(c => c.command === tile.button.command) || tile.commands[0];

// --- Render Section ---
export const DesktopTerminalDeck = ({ controller, tree, atShop, showMovePad, onToggleMovePad }: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    atShop: boolean;
    showMovePad: boolean;
    onToggleMovePad: () => void;
}) => {
    const [open, setOpen] = useState<string | null>(null);
    const [group, setGroup] = useState('all');
    const [desktopPeopleView, setDesktopPeopleView] = useState<'group' | 'online' | null>(null);
    const [desktopChatOpen, setDesktopChatOpen] = useState(false);
    const utilityToggleRequest = useCommandPanelStore(state => state.utilityToggleRequest);
    const peopleLogOpen = usePinnedGearReportStore(state => state.peopleOpen);
    const deckMinimized = usePinnedGearReportStore(state => state.desktopDeckMinimized);
    const catalogActionsOpen = useUIStore(state => isCatalogInlineMenu(state.popoverState) || isInlineActionPopover(state.popoverState));
    const handledUtilityToggle = React.useRef(utilityToggleRequest?.id || 0);
    const panelData = usePanelData();
    React.useEffect(() => {
        if (!utilityToggleRequest || handledUtilityToggle.current === utilityToggleRequest.id) return;
        handledUtilityToggle.current = utilityToggleRequest.id;
        if (utilityToggleRequest.panel === 'chat') {
            setDesktopChatOpen(v => {
                const next = utilityToggleRequest.openOnly ? true : !v;
                if (next && !(controller.game.whoLines || []).length) {
                    executeCommandPanelInput(controller.game, 'who', true, true, false, true);
                } else if (!next) {
                    controller.game.setParley?.(prev => ({ ...prev, active: false, mode: 'command', command: 'none', target: null, message: '' }));
                }
                return next;
            });
            return;
        }
        if (utilityToggleRequest.panel !== 'group' && utilityToggleRequest.panel !== 'players') return;
        const nextView = utilityToggleRequest.panel === 'group' ? 'group' : 'online';
        if (desktopPeopleView === nextView && peopleLogOpen) {
            setDesktopPeopleView(null);
            usePinnedGearReportStore.getState().setPeopleOpen(false);
            return;
        }
        setDesktopPeopleView(nextView);
        usePinnedGearReportStore.getState().setPeopleOpen(true);
        if (nextView === 'group') panelData.request('group', true);
        else executeCommandPanelInput(controller.game, 'who', true, true, false, true);
    }, [utilityToggleRequest, desktopPeopleView, peopleLogOpen, panelData, controller.game]);
    React.useEffect(() => {
        if (desktopPeopleView && !peopleLogOpen) setDesktopPeopleView(null);
    }, [desktopPeopleView, peopleLogOpen]);
    const closeDesktopChat = () => {
        setDesktopChatOpen(false);
        controller.game.setParley?.(prev => ({ ...prev, active: false, mode: 'command', command: 'none', target: null, message: '' }));
    };
    React.useEffect(() => {
        if (!desktopChatOpen) return;
        const dismiss = (event: PointerEvent) => {
            if (!(event.target instanceof Element)) return;
            if (event.target.closest('.desktop-terminal-chat-popover, .log-docked-input, #command-dock-bar, .docked-input-form, #mobile-chat-trigger')) return;
            closeDesktopChat();
        };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [desktopChatOpen]);
    const [classTag, setClassTag] = useState<TerminalClassTag | 'all'>('all');
    const remembered = React.useRef(new Map<string, { group: string; command: string | null; classTag: TerminalClassTag | 'all' }>());
    const activeMemoryKey = React.useRef<string | null>(null);
    const [command, setCommand] = useState<CustomButton | null>(null);
    const [target, setTarget] = useState<CommandActionTargetEntry | null>(null);
    const [fired, setFired] = useState<string | null>(null);
    const deck = useMobileTerminalDeck(controller, tree, open === 'social' || open === 'view' ? (open === 'view' ? 'room' : 'chat') : (open as MobileTerminalTile['id'] | null));
    const selection = useDesktopTerminalSelection(deck.getValidTargetsForCommand);
    const position = useDesktopTerminalDeckPosition(deckMinimized);
    const room = deck.tiles.find(t => t.id === 'room');
    const view = useMemo<MobileTerminalTile | null>(() => room ? {
        ...room, label: 'View', accent: '#dcd6ca', button: { ...room.button, command: 'look' },
        commands: [LOOK, ...room.commands.filter(c => /^(?:look|examine|consider|scout|search|watch|track)(?:\s|$)/i.test(c.command) && c.command !== 'look')],
    } : null, [room]);
    const coreSuggested = deck.fixedTiles?.length ? deck.fixedTiles : deck.suggestedTiles;
    const coreKeys = new Set(coreSuggested.map(tile => tile.suggestedKey));
    const predictionTiles = deck.suggestedTiles.filter(tile => !CORE_SUGGESTED_TILE_KEYS.has(tile.suggestedKey) && !coreKeys.has(tile.suggestedKey));
    const animatedPredictions = usePredictionTransitions(predictionTiles);
    const shown: { key: string; tile: DeckTile }[] = [
        ...coreSuggested.map(tile => ({ key: tile.suggestedKey, tile })),
    ];
    const active = open === 'social' ? deck.socialTile : open === 'view' ? view
        : shown.find(t => t.key === open)?.tile
        || predictionTiles.find(t => t.suggestedKey === open)
        || deck.tiles.find(t => t.id === open);
    const activeId = active?.id || null;
    const pickerTile = active && 'suggestedLabel' in active ? { ...active, label: active.suggestedLabel } : active;
    const togglePin = useDesktopPinnedCommandsStore(state => state.togglePin);
    const select = (key: string, tile: DeckTile) => {
        if (['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(key) && deck.syncAbilitiesIfNeeded()) return;
        if (open === key) return;
        const family = ['social', 'view', 'sug-shop', 'sug-practice'].includes(key) ? key : tile.id;
        const memoryKey = `${controller.game.characterName || 'guest'}:${family}`;
        activeMemoryKey.current = memoryKey;
        const saved = remembered.current.get(memoryKey);
        const groups = getTerminalVerbGroups(key === 'social' ? 'social' : tile.id, tile.commands);
        const restoredGroup = saved && groups.some(entry => entry.id === saved.group) ? saved.group : 'all';
        const restoredClass = saved && tile.commands.some(entry => getTerminalCommandClassTag(entry) === saved.classTag) ? saved.classTag : 'all';
        const restoredCommand = saved
            ? tile.commands.find(entry => entry.command === saved.command) || null
            : key === 'social' || tile.id === 'chat' ? null : primaryFor(tile) || null;
        setOpen(key); setGroup(restoredGroup); setClassTag(restoredClass);
        setCommand(restoredCommand); setTarget(null);
        remembered.current.set(memoryKey, {group: restoredGroup, command: restoredCommand?.command ?? null, classTag: restoredClass});
    };
    const savePicker = (patch: Partial<{group: string; command: string | null; classTag: TerminalClassTag | 'all'}>) => {
        const key = activeMemoryKey.current;
        if (!key) return;
        const previous = remembered.current.get(key) || {group: 'all', command: null, classTag: 'all' as const};
        remembered.current.set(key, {...previous, ...patch});
    };
    const changeGroup = (value: string) => { setGroup(value); savePicker({group: value}); };
    const changeClass = (value: TerminalClassTag | 'all') => { setClassTag(value); savePicker({classTag: value}); };
    const changeCommand = (value: CustomButton | null) => { setCommand(value); savePicker({command: value?.command ?? null}); };
    const movementSlotRef = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        const slot = movementSlotRef.current;
        if (!slot || !view) return;
        const browseView = () => { select('view', view); };
        const previewSwipe = (event: Event) => {
            const detail = (event as CustomEvent<{ cell: string; direction: SwipeDirection; command: string | null }>).detail;
            detail.command = getMovementPadSwipeCommand(detail.cell, detail.direction, controller.entries || [], (tree.grouped[1]?.buttons || []).filter(button => tree.sectionFor(button) === 'Doors'));
        };
        const swipe = (event: Event) => {
            const { cell, direction } = (event as CustomEvent<{ cell: string; direction: SwipeDirection }>).detail;
            const doors = (tree.grouped[1]?.buttons || []).filter(button => tree.sectionFor(button) === 'Doors');
            const command = getMovementPadSwipeCommand(cell, direction, controller.entries || [], doors);
            if (!command || controller.game.isSpectateMode || controller.game.gameState !== 'playing') return;
            if (controller.isHelpMode) controller.executeHelp(command);
            else executeCommandPanelInput(controller.game, command);
        };
        slot.addEventListener('mume:desktop-view-browse', browseView);
        slot.addEventListener('mume:desktop-movement-swipe-preview', previewSwipe);
        slot.addEventListener('mume:desktop-movement-swipe', swipe);
        return () => { slot.removeEventListener('mume:desktop-view-browse', browseView); slot.removeEventListener('mume:desktop-movement-swipe-preview', previewSwipe); slot.removeEventListener('mume:desktop-movement-swipe', swipe); };
    }, [view, open, tree, controller]);
    const close = () => { activeMemoryKey.current = null; setOpen(null); setTarget(null); setCommand(null); };
    const showFlash = (key: string) => {
        setFired(key);
        window.setTimeout(() => setFired(current => current === key ? null : current), 320);
    };
    const run = (key: string, tile: DeckTile, event: React.MouseEvent) => {
        const cmd = primaryFor(tile);
        if (['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(key) && deck.syncAbilitiesIfNeeded()) return;
        if (!cmd || controller.game.isSpectateMode) return;
        if (!cmd.command.trim()) { if (!['skills', 'spells'].includes(tile.id) || !deck.syncAbilitiesIfNeeded()) select(key, tile); return; }
        if (key === 'sug-shop' || key === 'sug-practice') {
            const panel = useCommandPanelStore.getState();
            if (key === 'sug-shop') { panel.requestShopOpen(); panel.requestTargetSection('shop'); }
            else { panel.requestPracticeOpen(); panel.requestTargetSection('practice'); }
            return;
        }
        const pointed = selection.resolve(tile, cmd) || ('suggestedTarget' in tile ? tile.suggestedTarget : tile.centerTarget);
        if (pointed && !isMobileCommandTargetless(cmd)) deck.executePair(cmd, pointed, event);
        else deck.executeQuick(cmd, event, tile.id);
        showFlash(key);
    };
    if (!position) return null;
    return <aside className="desktop-terminal-deck" style={position} aria-label="Desktop contextual command deck"
        onKeyDown={event => { if (event.key === 'Escape') close(); }}>
        {!deckMinimized && <div className="desktop-terminal-stream-header">
            <span className={`desktop-terminal-stream-label${!catalogActionsOpen && animatedPredictions.length > 0 ? ' is-suggested' : ''}`}>{!catalogActionsOpen && animatedPredictions.length > 0 ? '✦ Suggested' : 'Actions'}</span>
            {selection.keyword && <div className="desktop-terminal-selected-keyword">Selected: <span style={{ color: selection.color }}>{selection.keyword}</span></div>}
        </div>}
        {!deckMinimized && <div id="desktop-terminal-inline-actions-slot" className="desktop-terminal-inline-actions-bar" style={{ display: catalogActionsOpen ? 'flex' : 'none', flex: '0 0 auto', minWidth: 0 }} />}
        {!deckMinimized && <div className="desktop-terminal-workspace">
            <div className="desktop-terminal-controls" hidden={Boolean(pickerTile && activeId)} inert={Boolean(pickerTile && activeId)}><section className="desktop-terminal-action-zone" aria-label="Actions"><div className="desktop-terminal-stream">
                {!catalogActionsOpen && animatedPredictions.length > 0 && <div className="desktop-terminal-predictions" aria-label="Context suggestions">
                    {animatedPredictions.map(({ tile, leaving }) => {
                        const pointed = selection.resolve(tile, tile.suggestedCommand) || tile.suggestedTarget;
                        const subtitle = formatSuggestedCmdSubtitle(tile.suggestedCommand, pointed);
                        const token = pointed && getMobileTileTargetToken(pointed);
                        return <div key={tile.suggestedKey} className={`desktop-terminal-prediction-wrap prediction-animated${leaving ? ' is-leaving' : ''}`} aria-hidden={leaving || undefined} inert={leaving}><button type="button"
                            className={`desktop-terminal-prediction${fired === tile.suggestedKey ? ' is-fired' : ''}`}
                            aria-label={`${tile.suggestedLabel}: ${subtitle}`} title={`Run ${subtitle}`}
                            onClick={event => run(tile.suggestedKey, tile, event)}>
                            <strong style={{ color: getPredictionCommandColor(tile.suggestedKey, tile.suggestedCommand.command) }}>{tile.suggestedLabel}</strong>
                            <small>{token && subtitle.endsWith(` ${token}`) ? <>{subtitle.slice(0, -token.length)}<span style={{ color: selection.colorFor(pointed!) }}>{token}</span></> : subtitle}</small>
                        </button><button type="button" className="desktop-terminal-browse" aria-label={`Browse ${tile.suggestedLabel} actions`} title="Browse actions and targets" onClick={() => select(tile.suggestedKey, tile)}>›</button></div>;
                    })}
                </div>}
                {!catalogActionsOpen && animatedPredictions.length > 0 && <div className="desktop-terminal-stream-divider" aria-hidden="true" />}
                <div className="desktop-terminal-grid">
                    {shown.map(({key,tile}) => {
                        const primary = primaryFor(tile);
                        const needsSync = deck.abilitySyncStatus !== 'ready' && ['fixed-fight', 'fixed-damage', 'fixed-control', 'fixed-use'].includes(key);
                        const pointed = primary ? selection.resolve(tile, primary) || ('suggestedTarget' in tile ? tile.suggestedTarget : tile.centerTarget) : undefined;
                        const subtitle = primary && pointed && !isMobileCommandTargetless(primary, tile.id) ? formatSuggestedCmdSubtitle(primary, pointed) : primary ? getTerminalCommandShortLabel(primary).toLowerCase() : '—';
                        const token = pointed && getMobileTileTargetToken(pointed);
                        return <div key={key} className="desktop-terminal-tile-wrap"><button type="button" className={`desktop-terminal-tile${open === key ? ' is-selected' : ''}${fired === key ? ' is-fired' : ''}`}
                            aria-label={`${'suggestedLabel' in tile ? tile.suggestedLabel : tile.label}: ${subtitle}`} aria-expanded={open === key} disabled={!primary} title={`Run ${subtitle}`}
                            onClick={event => run(key,tile,event)}>
                            <strong style={{color: needsSync ? '#777' : 'suggestedAccent' in tile ? tile.suggestedAccent : tile.accent}}>{'suggestedLabel' in tile ? tile.suggestedLabel : tile.label}</strong>
                            <small>{needsSync ? 'sync' : token && subtitle.endsWith(` ${token}`) ? <>{subtitle.slice(0, -token.length)}<span style={{ color: selection.colorFor(pointed!) }}>{token}</span></> : subtitle}</small>
                        </button><button type="button" className="desktop-terminal-browse" aria-label={`Browse ${'suggestedLabel' in tile ? tile.suggestedLabel : tile.label} actions`} title="Browse actions and targets" disabled={!primary} onClick={() => select(key,tile)}>›</button></div>;
                    })}
                </div>
            </div>
            </section>
            <section className="desktop-terminal-movement-zone" hidden={!showMovePad} aria-label="Movement"><div ref={movementSlotRef} id="desktop-movement-pad-slot" className="desktop-terminal-movement-slot" aria-label="Movement pad"/></section>
            </div>
            {(pickerTile && activeId) && <div className="desktop-terminal-picker">
                <MobileTerminalDeckPicker controller={controller} tile={pickerTile} desktop isSocial={open === 'social'} onPinCommand={cmd => togglePin(controller.game.characterName, cmd.command)}
                    targets={deck.getTileTargets(activeId)} activeGroupId={group} onSelectGroup={changeGroup} desktopClassTag={classTag} onDesktopClassTagChange={changeClass}
                    selectedCommand={command} onSelectCommand={changeCommand} selectedTarget={target} onSelectTarget={setTarget}
                    getValidTargetsForCommand={deck.getValidTargetsForCommand}
                    onExecuteQuick={(cmd,event) => { deck.rememberAction(open || undefined, cmd); deck.executeQuick(cmd,event,activeId); }}
                    onExecutePair={(cmd,target,event) => { deck.rememberAction(open || undefined, cmd); deck.executePair(cmd,target,event); }} onStagedExecuted={() => undefined} onClose={close}/>
            </div>}
        </div>}
        {!deckMinimized && <div className="desktop-terminal-log-pins" aria-label="Pinned commands">
            <DesktopCommandBar pinnedOnly activeGroup={null} onToggleGroup={() => undefined} controller={controller} tree={tree} atShop={atShop}/>
        </div>}
        {desktopChatOpen && (() => {
            const chatTile = deck.tiles.find(t => t.id === 'chat');
            if (!chatTile) return null;
            return <div className="desktop-terminal-chat-popover">
                <MobileChatPopover controller={controller} tile={chatTile}
                    getTargets={button => deck.getValidTargetsForCommand('chat', button)}
                    onQuick={(button, event) => deck.executeQuick(button, event, 'chat')}
                    onPair={(button, target, event) => deck.executePair(button, target, event)}
                    onClose={closeDesktopChat} />
            </div>;
        })()}
        {desktopPeopleView && peopleLogOpen && (() => {
            const slot = typeof document !== 'undefined' ? document.getElementById('mobile-people-log-view-slot') : null;
            if (!slot) return null;
            const groupTile = deck.tiles.find(t => t.id === 'group');
            const onlineCommands = [
                createButton({ id: 'desktop-online-whois', label: 'Whois', command: 'whois %n', setId: 'People' }),
                createButton({ id: 'desktop-online-tell', label: 'Tell', command: 'tell %n', setId: 'trait-communication' }),
            ];
            const entryOnline = (controller.entries || []).filter(entry => entry.group === 'online' || entry.scope === 'remote');
            const onlineTargets = entryOnline.length ? entryOnline : (controller.game.whoList || []).map(name => ({
                id: `online:${name.toLowerCase()}`,
                label: name,
                keyword: name,
                context: name,
                category: 'cat-ally-remote',
                group: 'online' as const,
                scope: 'remote' as const,
            }));
            return createPortal(<MobilePeoplePopover
                view={desktopPeopleView}
                members={deck.getTileTargets('group')}
                selfName={controller.game.characterName || ''}
                selfStats={controller.vitals.stats}
                selfRoom={controller.game.roomName || ''}
                found={onlineTargets}
                groupCommands={groupTile?.commands || []}
                findCommands={onlineCommands}
                validTargets={button => deck.getValidTargetsForCommand('group', button)}
                onAction={(button, item, event) => deck.executePair(button, item, event)}
                whoLines={controller.game.whoLines || []}
                whereLines={controller.ui.whereLines || []}
                onPeopleTab={tab => executeCommandPanelInput(controller.game, tab === 'online' ? 'who' : 'where', true, true, false, true)}
            />, slot);
        })()}
    </aside>;
};
