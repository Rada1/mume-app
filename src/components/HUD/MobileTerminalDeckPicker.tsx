/** @file MobileTerminalDeckPicker.tsx — Zero-log-overlap 2-column [Actions | Targets] retro terminal picker with continuous slide-to-select support. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type { CustomButton, SwipeDirection } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { MobileTerminalTile } from '../../hooks/useMobileTerminalDeck';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import {
    getTerminalCommandClassTag,
    getTerminalCommandShortLabel,
    getTerminalVerbGroups,
    type TerminalClassTag,
    type TerminalTileId,
} from '../../utils/mobileTerminalDeck';
import { getTerminalAbilityGroup } from '../../utils/mobileTerminalVerbGroups';
import { canDirectSocialShortcut } from '../../utils/commandTreeSocial';
import { isMobileCommandTargetless } from '../../utils/mobileCommandTiles';
import { MobileTakeCart } from './MobileTakeCart';
import { MobileMountCargo } from './MobileMountCargo';
import { isCommandTreeOffensiveTargetAction } from '../../utils/commandTreeCurrentTarget';
import { useSelectedDesktopCommandScroll } from '../../hooks/useSelectedDesktopCommandScroll';
import { useMultiTouchDragScroll } from '../../hooks/useMobileTerminalScroll';
import { useSecondaryTerminalFilterTouch } from '../../hooks/useSecondaryTerminalFilterTouch';
import { getTwoArgKind, MobileTerminalStagedTargets } from './MobileTerminalStagedTargets';
import { ChatTranscriptContent } from '../Messages/ChatTranscriptContent';
import { getChatMessageDetails, getChatReplyDetails } from '../../utils/chatWindowUtils';
import { gearTargetLabel } from '../../utils/gearTargetLabel';
import { useWhoListRefresh } from '../../hooks/useWhoListRefresh';
import { isRemotePlayerSpellCommand } from '../../utils/locateLifeTargets';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MobileTerminalSwipeGrid } from './MobileTerminalSwipeGrid';
import { formatNumberedTargetLabel } from '../../utils/numberedTargetLabel';
import { useUIStore } from '../../stores/useUIStore';
import { getMobileTerminalPointedTarget } from '../../utils/mobileTerminalPointedTarget';
import './MobileTerminalPickerCompact.css';

const isDirectedChatCommand = (cmd: CustomButton): boolean =>
    /^(?:tell|whisper|ask)\b/i.test(cmd.command.trim()) && !/^tell\s+group\b/i.test(cmd.command.trim());

const CHAT_SCOPE_CHANNELS: Record<string, Set<string>> = {
    room: new Set(['say', 'whisper', 'ask', 'emote']),
    group: new Set(['group', 'gtell', 'gsay', 'tell group']),
    direct: new Set(['tell']),
    area: new Set(['yell', 'shout', 'sing']),
    global: new Set(['narrate', 'pray']),
};

interface MobileTerminalDeckPickerProps {
    controller: ReturnType<typeof useCommandTreeController>;
    tile: MobileTerminalTile;
    isSocial?: boolean;
    desktop?: boolean;
    panelTabs?: { value: string; options: { id: string; label: string }[]; onChange: (id: string) => void };
    suppressWhoRefresh?: boolean;
    peopleFinder?: boolean;
    hideAbilityFilters?: boolean;
    emptyTargetsLabel?: string;
    desktopClassTag?: TerminalClassTag | 'all';
    onDesktopClassTagChange?: (tag: TerminalClassTag | 'all') => void;
    onPinCommand?: (command: CustomButton) => void;
    targets: CommandActionTargetEntry[];
    activeGroupId: string;
    onSelectGroup: (groupId: string) => void;
    selectedCommand: CustomButton | null;
    onSelectCommand: (cmd: CustomButton | null) => void;
    selectedTarget: CommandActionTargetEntry | null;
    onSelectTarget: (target: CommandActionTargetEntry | null) => void;
    hoveringClose?: boolean;
    hoveringCancel?: boolean;
    hoveredCommand?: string | null;
    isDragging?: boolean;
    getValidTargetsForCommand: (tileId: TerminalTileId, button: CustomButton) => CommandActionTargetEntry[];
    onExecuteQuick: (button: CustomButton, event: React.MouseEvent) => void;
    onExecutePair: (button: CustomButton, target: CommandActionTargetEntry, event: React.MouseEvent) => void;
    onStagedExecuted: () => void;
    haptic?: (duration: number) => void;
    onClose: () => void;
    getSwipeCommand?: (tile: MobileTerminalTile, direction: SwipeDirection) => CustomButton | null;
    deckMode?: 'suggested' | 'all';
    forceList?: boolean;
}

// --- Two-Way Terminal Picker ---
export const MobileTerminalDeckPicker: React.FC<MobileTerminalDeckPickerProps> = ({
    controller,
    tile,
    isSocial = false,
    desktop = false,
    panelTabs,
    suppressWhoRefresh = false,
    peopleFinder = false,
    hideAbilityFilters = false,
    emptyTargetsLabel,
    desktopClassTag,
    onDesktopClassTagChange,
    onPinCommand,
    targets,
    activeGroupId,
    onSelectGroup,
    selectedCommand,
    onSelectCommand,
    selectedTarget: manuallySelectedTarget,
    onSelectTarget,
    hoveringClose = false,
    hoveringCancel = false,
    hoveredCommand = null,
    isDragging = false,
    getValidTargetsForCommand,
    onExecuteQuick,
    onExecutePair,
    onStagedExecuted,
    haptic,
    onClose,
    getSwipeCommand,
    deckMode = 'suggested',
    forceList = false,
}) => {
    const oneHandedMode = useSettingsStore(state => state.oneHandedMode);
    const inlineSelection = useUIStore(state => state.selectedTarget);
    const corpseTarget = 'suggestedKey' in tile && tile.suggestedKey === 'sug-corpse' ? (tile as SuggestedTerminalTile).suggestedTarget : undefined;
    const automaticTarget = (selectedCommand ? getMobileTerminalPointedTarget(tile, selectedCommand,
        getValidTargetsForCommand(tile.id, selectedCommand), inlineSelection) : undefined)
        || corpseTarget;
    const selectedTarget = manuallySelectedTarget || automaticTarget || null;
    const [cargoOpen, setCargoOpen] = useState(false);
    useEffect(() => setCargoOpen(false), [tile.id, controller.game.roomNum]);
    const showSwipeGrid = !desktop && (!tile.pickerFromPrediction || tile.id === 'mount') && (!oneHandedMode || tile.id === 'mount') && !forceList && !isSocial && !peopleFinder && Boolean(getSwipeCommand);
    const filterTouch = useSecondaryTerminalFilterTouch();
    const commandFirst = !desktop && (tile.id === 'skills' || tile.id === 'spells');
    const twoArgKind = getTwoArgKind(selectedCommand);
    const verbGroups = useMemo(() => peopleFinder ? [] : getTerminalVerbGroups(isSocial ? 'social' : tile.id, tile.commands), [peopleFinder, isSocial, tile.id, tile.commands]);
    const requiresGroup = ['skills', 'spells', 'doors', 'inventory', 'equipped', 'chat'].includes(tile.id);
    useEffect(() => {
        if (requiresGroup && verbGroups.length && !verbGroups.some(group => group.id === activeGroupId)) {
            const selectedGroup = verbGroups.find(group => group.commands.some(command => command.command === selectedCommand?.command))?.id;
            onSelectGroup(verbGroups.find(group => group.id === selectedGroup)?.id || verbGroups[0].id);
        }
    }, [requiresGroup, verbGroups, activeGroupId, selectedCommand, onSelectGroup]);
    const availableClassTags = useMemo<TerminalClassTag[]>(() => {
        if (tile.id !== 'skills') return [];
        const order: TerminalClassTag[] = ['WAR'];
        const present = new Set(tile.commands.map(getTerminalCommandClassTag).filter((t): t is TerminalClassTag => Boolean(t)));
        return order.filter(tag => present.has(tag));
    }, [tile.commands, tile.id]);
    const [localClassTag, setLocalClassTag] = useState<TerminalClassTag | 'all'>('all');
    const activeClassTag = tile.id === 'spells' || tile.id === 'skills' ? 'all' : (desktopClassTag ?? localClassTag);
    const setActiveClassTag = onDesktopClassTagChange ?? setLocalClassTag;
    const actionsBodyRef = useSelectedDesktopCommandScroll(desktop, tile.id, selectedCommand?.command, activeGroupId, activeClassTag);
    const [firedTargetId, setFiredTargetId] = useState<string | null>(null);
    const [firedCommand, setFiredCommand] = useState<string | null>(null);
    const [hoverTargetId, setHoverTargetId] = useState<string | null>(null);
    const heldSocial = useRef<CustomButton | null>(null);
    const commandFlashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!desktop) setLocalClassTag('all');
    }, [tile.id, desktop]);

    useEffect(() => () => {
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        if (commandFlashTimer.current) clearTimeout(commandFlashTimer.current);
    }, []);

    const flashTarget = (id: string) => {
        setFiredTargetId(id);
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setFiredTargetId(null), 320);
    };

    const visibleTargets = useMemo(() => {
        if (tile.id === 'loot') return targets;
        if (isSocial) return selectedCommand && !canDirectSocialShortcut(selectedCommand) ? [] : targets;
        if (selectedCommand) return getValidTargetsForCommand(tile.id, selectedCommand);
        if (activeGroupId !== 'all') {
            const group = verbGroups.find(g => g.id === activeGroupId);
            if (group && group.commands.length > 0) {
                const allowedIds = new Set<string>();
                const allowedContexts = new Set<string>();
                const collected: CommandActionTargetEntry[] = [];
                for (const cmd of group.commands) {
                    if (isMobileCommandTargetless(cmd)) continue;
                    for (const entry of getValidTargetsForCommand(tile.id, cmd)) {
                        if (!allowedIds.has(entry.id)) {
                            allowedIds.add(entry.id);
                            allowedContexts.add(entry.context.toLowerCase());
                            collected.push(entry);
                        }
                    }
                }
                const narrowed = targets.filter(e => allowedIds.has(e.id) || allowedContexts.has(e.context.toLowerCase()));
                if (narrowed.length > 0) return narrowed;
                if (collected.length > 0) return collected;
            }
        }
        return targets;
    }, [activeGroupId, getValidTargetsForCommand, isSocial, selectedCommand, targets, tile.id, verbGroups]);

    const validCommandsForTarget = useMemo(() => {
        if (!selectedTarget) return null;
        const set = new Set<string>();
        for (const cmd of tile.commands) {
            if (corpseTarget && selectedTarget.id === corpseTarget.id) { set.add(cmd.command); continue; }
            if (isSocial) { if (canDirectSocialShortcut(cmd)) set.add(cmd.command); continue; }
            if (isMobileCommandTargetless(cmd)) continue;
            const valid = getValidTargetsForCommand(tile.id, cmd);
            if (valid.some(entry => entry.id === selectedTarget.id || entry.context.toLowerCase() === selectedTarget.context.toLowerCase())) {
                set.add(cmd.command);
            }
        }
        return set;
    }, [corpseTarget, getValidTargetsForCommand, isSocial, selectedTarget, tile.commands, tile.id]);
    const swipeCommands = useMemo(() => {
        if (!showSwipeGrid || !getSwipeCommand) return new Set<string>();
        const directions: SwipeDirection[] = ['nw', 'up', 'ne', 'left', 'right', 'sw', 'down', 'se'];
        return new Set(directions.map(direction => getSwipeCommand(tile, direction)?.command).filter(Boolean));
    }, [showSwipeGrid, getSwipeCommand, tile]);

    const showChatHistory = tile.id === 'chat' && !isSocial
        && (!selectedCommand || !isDirectedChatCommand(selectedCommand));
    const refreshWhoList = useWhoListRefresh(controller.game.whoList || [], controller.game.executeCommand, true);
    const isTellSelected = tile.id === 'chat' && !isSocial && Boolean(selectedCommand)
        && /^tell\b/i.test(selectedCommand!.command.trim()) && !/^tell\s+group\b/i.test(selectedCommand!.command.trim());
    const isWhoisSelected = Boolean(selectedCommand && (/^whois(?:\s|$)/i.test(selectedCommand.command.trim()) || isRemotePlayerSpellCommand(selectedCommand.command)));

    useEffect(() => {
        if (isTellSelected || (isWhoisSelected && !suppressWhoRefresh)) refreshWhoList();
    }, [isTellSelected, isWhoisSelected, refreshWhoList, suppressWhoRefresh]);

    const scopedChat = useMemo(() => {
        const base = controller.communication.chat;
        if (!showChatHistory || activeGroupId === 'all') return base;
        const allowed = CHAT_SCOPE_CHANNELS[activeGroupId];
        if (!allowed) return base;
        const filtered = base.messages.filter(msg => {
            const ch = (getChatMessageDetails(msg)?.channel || '').toLowerCase();
            return allowed.has(ch);
        });
        return { ...base, visibleMessages: filtered };
    }, [activeGroupId, controller.communication.chat, showChatHistory]);

    const flashCommand = (cmd: CustomButton) => {
        setFiredCommand(cmd.command);
        if (commandFlashTimer.current) clearTimeout(commandFlashTimer.current);
        commandFlashTimer.current = setTimeout(() => setFiredCommand(null), 320);
    };

    const handleCommandClick = (cmd: CustomButton, event: React.MouseEvent) => {
        if (tile.id === 'mount' && cargoOpen) setCargoOpen(false);
        if (isSocial) {
            flashCommand(cmd); haptic?.(12);
            if (selectedTarget && canDirectSocialShortcut(cmd)) {
                onExecutePair(cmd, selectedTarget, event); flashTarget(selectedTarget.id);
            } else if (desktop && canDirectSocialShortcut(cmd)) {
                onSelectCommand(cmd);
            } else {
                onSelectCommand(null); onExecuteQuick(cmd, event);
            }
            return;
        }
        if (tile.id === 'loot' && ['mobile-terminal-get-from', 'mobile-terminal-loot-all'].includes(cmd.id)) {
            onSelectCommand(cmd);
            if (selectedTarget) onExecutePair(cmd, selectedTarget, event);
            else onExecuteQuick(cmd, event);
            flashCommand(cmd); return;
        }
        if (tile.id === 'loot' && /^butcher\b/i.test(cmd.command)) {
            onSelectCommand(cmd);
            if (selectedTarget) onExecutePair(cmd, selectedTarget, event);
            else onExecuteQuick(cmd, event);
            flashCommand(cmd); return;
        }
        if (tile.id === 'group' && /^(?:group|assist|ass)(?:\s+%n(?:\|[^\s]+)?)?$/i.test(cmd.command.trim())) {
            onExecuteQuick(cmd, event); return;
        }
        if (tile.id === 'fight' && isMobileCommandTargetless(cmd, tile.id)) {
            onExecuteQuick(cmd, event); return;
        }
        if (commandFirst && selectedTarget && getValidTargetsForCommand(tile.id, cmd).some(entry => entry.id === selectedTarget.id)) {
            onSelectCommand(cmd); onExecutePair(cmd, selectedTarget, event); flashTarget(selectedTarget.id); return;
        }
        if (selectedTarget && !commandFirst) {
            onExecutePair(cmd, selectedTarget, event);
            flashTarget(selectedTarget.id);
            return;
        }
        if (tile.id === 'chat' && !isSocial && !isDirectedChatCommand(cmd)) {
            onSelectCommand(null);
            onExecuteQuick(cmd, event);
            return;
        }
        if (isMobileCommandTargetless(cmd, tile.id) || (tile.id === 'info' && !/^(?:whois|tell)(?:\s|$)/i.test(cmd.command.trim()))) {
            onExecuteQuick(cmd, event);
            return;
        }
        onSelectCommand(!desktop && selectedCommand?.command === cmd.command ? null : cmd);
    };

    const handleTargetClick = (entry: CommandActionTargetEntry, event: React.MouseEvent) => {
        if (tile.id === 'loot') { onSelectTarget(selectedTarget?.id === entry.id ? null : entry); return; }
        if (selectedCommand) {
            onExecutePair(selectedCommand, entry, event);
            flashTarget(entry.id);
            return;
        }
        onSelectTarget(selectedTarget?.id === entry.id ? null : entry);
    };

    const actionsDragScroll = useMultiTouchDragScroll((rowEl, event) => {
        const cmdStr = rowEl.dataset.terminalVerb;
        if (!cmdStr) return;
        const match = tile.commands.find(c => c.command === cmdStr);
        if (match) handleCommandClick(match, event as unknown as React.MouseEvent);
    }, isSocial ? {
        canHold: row => tile.commands.some(cmd => cmd.command === row.dataset.terminalVerb && canDirectSocialShortcut(cmd)),
        onStart: row => {
            const cmd = tile.commands.find(c => c.command === row.dataset.terminalVerb);
            if (!cmd) return;
            heldSocial.current = cmd;
            onSelectTarget(null); onSelectCommand(cmd); haptic?.(12);
        },
        onHover: (x, y) => {
            const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-terminal-target]');
            setHoverTargetId(targets.find(t => t.id === row?.dataset.terminalTarget)?.id ?? null);
        },
        onEnd: (event, cancelled) => {
            const cmd = heldSocial.current;
            heldSocial.current = null;
            setHoverTargetId(null);
            const row = cancelled ? null : document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-terminal-target]');
            const target = targets.find(t => t.id === row?.dataset.terminalTarget);
            if (cmd && target) {
                onExecutePair(cmd, target, event as unknown as React.MouseEvent);
                flashCommand(cmd); flashTarget(target.id);
                onSelectCommand(null);
            }
            if (cancelled) onSelectCommand(null);
        },
    } : undefined);

    const targetsDragScroll = useMultiTouchDragScroll((rowEl, event) => {
        const targetId = rowEl.dataset.terminalTarget;
        if (!targetId) return;
        const match = visibleTargets.find(entry => entry.id === targetId);
        if (match) handleTargetClick(match, event as unknown as React.MouseEvent);
    }, undefined, !desktop && Boolean(selectedCommand && isDirectedChatCommand(selectedCommand)));

    const renderCommandRow = (cmd: CustomButton) => {
        const isSelected = selectedCommand?.command === cmd.command;
        const isFired = firedCommand === cmd.command;
        const isDisabled = !commandFirst && validCommandsForTarget !== null && !validCommandsForTarget.has(cmd.command);
        const classTag = (tile.id === 'skills' || tile.id === 'spells') ? getTerminalCommandClassTag(cmd) : null;
        return (
            <button
                key={cmd.id || cmd.command}
                type="button"
                disabled={isDisabled}
                data-terminal-verb={cmd.command}
                style={(tile.id === 'skills' || tile.id === 'spells') ? { '--ability-color': getTerminalAbilityGroup(cmd).color } as React.CSSProperties : undefined}
                className={`mobile-terminal-row${isSelected ? ' is-selected' : ''}${isFired ? ' is-fired' : ''}${isDisabled ? ' is-disabled' : ''}`}
                title={onPinCommand ? "Right-click to toggle pin" : undefined}
                onContextMenu={onPinCommand ? event => { event.preventDefault(); onPinCommand(cmd); flashCommand(cmd); } : undefined}
                onClick={event => handleCommandClick(cmd, event)}
            >
                <span className="mobile-terminal-row-main">
                    {isSelected || isFired ? '› ' : ''}{tile.id === 'loot' && cmd.id === 'mobile-terminal-get-from' ? 'Loot valuables' : tile.id === 'loot' && cmd.id === 'mobile-terminal-loot-all' ? 'Loot all' : getTerminalCommandShortLabel(cmd)}
                </span>
                {controller.vitals.target && isCommandTreeOffensiveTargetAction(cmd) && <Crosshair size={12} aria-label="Current target" style={{ flexShrink: 0, marginLeft: 3 }} />}
                {classTag && <span className="mobile-terminal-class-tag">{classTag}</span>}
            </button>
        );
    };

    const renderTargetRow = (entry: CommandActionTargetEntry) => {
        const isSelected = selectedTarget?.id === entry.id || hoverTargetId === entry.id;
        const isFired = firedTargetId === entry.id;
        const rowCls = `mobile-terminal-row${isSelected ? ' is-selected' : ''}${isFired ? ' is-fired' : ''}`;
        const gear = entry.gearRow;
        if (tile.id === 'equipped' && gear) {
            const slotText = entry.group === 'worn' ? (gear.slotLabel || gear.slot || 'worn') : '';
            const itemLabel = gearTargetLabel(gear.name);
            return (
                <button key={entry.id} type="button" data-terminal-target={entry.id} className={rowCls} onClick={event => handleTargetClick(entry, event)}>
                    <span className="mobile-terminal-row-equip">
                        {slotText && <span className="mobile-terminal-slot">&lt;{slotText}&gt;</span>}
                        <span className={`mobile-terminal-item-name${entry.group === 'inventory' ? ' is-inv' : ''}`} style={{ color: controller.targetSelection.colorFor(entry.category) }}>
                            {isFired || isSelected ? '› ' : ''}{formatNumberedTargetLabel(itemLabel, entry.context)}
                        </span>
                    </span>
                </button>
            );
        }

        const doorMeta = entry.hasDoor ? (entry.isLocked ? 'locked' : entry.isClosed ? 'closed' : 'open') : '';
        const baseLabel = tile.id === 'inventory' || tile.id === 'equipped' ? gearTargetLabel(entry.label) : entry.label;
        return (
            <button key={entry.id} type="button" data-terminal-target={entry.id} className={rowCls} onClick={event => handleTargetClick(entry, event)}>
                <span className="mobile-terminal-row-main" style={{ color: controller.targetSelection.colorFor(entry.category) }}>{isFired || isSelected ? '› ' : ''}{formatNumberedTargetLabel(baseLabel, entry.context)}</span>
                {doorMeta && <span className="mobile-terminal-row-meta">{doorMeta}</span>}
            </button>
        );
    };

    const hasFilterTabs = !showSwipeGrid && !hideAbilityFilters && (verbGroups.length > 1 || availableClassTags.length > 1);
    const pickerTitle = !showSwipeGrid && hideAbilityFilters ? (verbGroups.find(group => group.id === activeGroupId)?.label || tile.label) : tile.label;
    const predictionPickerClass = tile.pickerFromPrediction ? ' is-prediction-picker' : '';

    if (!desktop && tile.id === 'take') return <section className={`command-tree-branch mobile-terminal-picker${predictionPickerClass}`} aria-label="Take terminal picker"><MobileTakeCart
        controller={controller}
        onClose={onClose}
        immediateLoot={'suggestedKey' in tile && tile.suggestedKey === 'sug-take'}
        onItemExecuted={onStagedExecuted}
        haptic={haptic}
    /></section>;
    const showMountCargo = !desktop && tile.id === 'mount' && (cargoOpen || hoveredCommand === '__mount_cargo__');
    const mountCargoTarget = showMountCargo
        ? (selectedTarget || targets.find(entry => entry.category === 'cat-mount') || { id: 'own-mount', label: 'Mount', context: 'mount', keyword: 'mount', category: 'cat-mount', group: 'npcs' as const, scope: 'room' as const })
        : null;

    return (
        <section className={`command-tree-branch mobile-terminal-picker${predictionPickerClass}${isDragging ? ' is-dragging' : ''}${isDragging && hoveringCancel ? ' is-cancel-zone' : ''}${showSwipeGrid ? ` has-swipe-grid is-deck-${deckMode}` : ''}`} aria-label={`${tile.label} terminal picker`}>
            {(!showSwipeGrid || panelTabs || tile.id === 'loot' || tile.id === 'mount') && <header className="mobile-terminal-focal-bar" {...filterTouch}>
                {panelTabs && <div className="mobile-terminal-focal-tabs" style={tile.id === 'inventory' || tile.id === 'equipped' ? { order: 1, justifyContent: 'flex-end' } : undefined} role="tablist" aria-label="Panel view">{panelTabs.options.map(option => <button key={option.id} type="button" role="tab" aria-selected={panelTabs.value === option.id} className={`mobile-terminal-focal-tab${panelTabs.value === option.id ? ' is-active' : ''}`} onClick={() => panelTabs.onChange(option.id)}>{option.label}</button>)}</div>}
                {hasFilterTabs ? (
                    <div className={`mobile-terminal-focal-tabs${commandFirst ? ' has-ability-rows' : ''}`} role="tablist" aria-label={`${tile.label} filters`}>
                        {!requiresGroup && <button
                            type="button"
                            role="tab"
                            aria-selected={activeGroupId === 'all' && activeClassTag === 'all'}
                            data-terminal-group="all"
                            className={`mobile-terminal-focal-tab${activeGroupId === 'all' && activeClassTag === 'all' ? ' is-active' : ''}`}
                            onClick={() => { haptic?.(10); if (commandFirst) onSelectTarget(null); onSelectGroup('all'); setActiveClassTag('all'); }}
                        >
                            All
                        </button>}
                        {verbGroups.length > 1 && verbGroups.map(tab => {
                            const isCur = activeGroupId === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isCur}
                                    data-terminal-group={tab.id}
                                    data-ability-filter={tile.id === 'skills' || tile.id === 'spells' ? tab.id : undefined}
                                    style={(tile.id === 'skills' || tile.id === 'spells') ? { '--ability-color': getTerminalAbilityGroup(tab.commands[0]).color } as React.CSSProperties : undefined}
                                    className={`mobile-terminal-focal-tab${isCur ? ' is-active' : ''}`}
                                    onClick={() => {
                                        haptic?.(10);
                                        if (commandFirst) onSelectTarget(null);
                                        const nextId = isCur && !requiresGroup ? 'all' : tab.id;
                                        onSelectGroup(nextId);
                                        if (nextId !== 'all' && selectedCommand && !tab.commands.some(c => c.command === selectedCommand.command)) {
                                            onSelectCommand(null);
                                        }
                                    }}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                        {availableClassTags.length > 1 && (
                            <>
                                {verbGroups.length > 1 && <span className="mobile-terminal-tab-sep" aria-hidden="true" />}
                                {availableClassTags.map(tag => {
                                    const isCur = activeClassTag === tag;
                                    return (
                                        <button
                                            key={tag}
                                            type="button"
                                            role="tab"
                                            aria-selected={isCur}
                                            className={`mobile-terminal-focal-tab${isCur ? ' is-active' : ''}`}
                                            onClick={() => { haptic?.(10); if (commandFirst) onSelectTarget(null); setActiveClassTag(isCur ? 'all' : tag); if (desktop && !isCur && selectedCommand && getTerminalCommandClassTag(selectedCommand) !== tag) onSelectCommand(null); }}
                                        >
                                            {tag}
                                        </button>
                                    );
                                })}
                            </>
                        )}
                    </div>
                ) : (
                    <strong className="mobile-terminal-focal-title" style={{ color: tile.accent }}>{pickerTitle}</strong>
                )}
                <button
                    type="button"
                    data-terminal-close="true"
                    style={panelTabs && (tile.id === 'inventory' || tile.id === 'equipped') ? { order: 2 } : undefined}
                    aria-label="Close"
                    className={`mobile-terminal-focal-close${hoveringClose ? ' is-hovered' : ''}`}
                    onClick={onClose}
                >
                    ×
                </button>
            </header>}

            <div className="mobile-terminal-picker-cols mobile-terminal-picker-cols-clean">
                <div className="mobile-terminal-col mobile-terminal-col-actions">
                    <div ref={actionsBodyRef} className="mobile-terminal-col-body" data-terminal-scroll="true" {...actionsDragScroll}>
                        {!showSwipeGrid && !desktop && tile.id === 'mount' && <button type="button" className="mobile-terminal-row" onClick={() => setCargoOpen(true)}>Cargo</button>}
                        {showSwipeGrid && getSwipeCommand && <MobileTerminalSwipeGrid tile={tile} getSwipeCommand={getSwipeCommand}
                            hasTarget={Boolean(controller.vitals.target)}
                            selectedCommand={selectedCommand} onSelect={handleCommandClick}
                            onCargo={tile.id === 'mount' ? () => setCargoOpen(true) : undefined}
                            hoveredCommand={cargoOpen && !hoveredCommand ? '__mount_cargo__' : hoveredCommand}
                            isDisabled={cmd => !commandFirst && validCommandsForTarget !== null && !validCommandsForTarget.has(cmd.command)} />}
                        {verbGroups.length > 0 ? (
                            (activeGroupId === 'all' ? verbGroups : verbGroups.filter(g => g.id === activeGroupId))
                                .map(group => ({
                                    ...group,
                                    commands: group.commands.filter(c => !swipeCommands.has(c.command)
                                        && (activeClassTag === 'all' || getTerminalCommandClassTag(c) === activeClassTag)),
                                }))
                                .filter(group => group.commands.length > 0)
                                .map(group => (
                                    <React.Fragment key={group.id}>
                                        {!showSwipeGrid && activeGroupId === 'all' && <div className="mobile-terminal-section-hdr" style={(tile.id === 'skills' || tile.id === 'spells') ? { color: getTerminalAbilityGroup(group.commands[0]).color } : undefined}>{group.label}</div>}
                                        {group.commands.map(renderCommandRow)}
                                    </React.Fragment>
                                ))
                        ) : (
                            tile.commands.length > 0
                                ? tile.commands
                                    .filter(c => !swipeCommands.has(c.command) && (activeClassTag === 'all' || getTerminalCommandClassTag(c) === activeClassTag))
                                    .map(renderCommandRow)
                                : <p className="mobile-terminal-empty">No actions available.</p>
                        )}
                    </div>
                </div>
                <div className="mobile-terminal-col mobile-terminal-col-targets">
                    {mountCargoTarget ? (
                        <MobileMountCargo controller={controller} mount={mountCargoTarget} onBack={() => setCargoOpen(false)} />
                    ) : showChatHistory ? (
                        <div className="mobile-terminal-chat-history">
                            <ChatTranscriptContent
                                chat={scopedChat}
                                isVisible
                                showComposer={false}
                                onReplyPrepared={message => {
                                    const reply = getChatReplyDetails(message);
                                    if (reply) controller.communication.handleCommand(`${reply.command}${reply.target ? ` ${reply.target}` : ''}`);
                                }}
                            />
                        </div>
                    ) : twoArgKind && selectedCommand && tile.id !== 'loot' ? (
                        <MobileTerminalStagedTargets
                            controller={controller}
                            tileId={tile.id}
                            command={selectedCommand}
                            kind={twoArgKind}
                            haptic={haptic}
                            onExecuted={onStagedExecuted}
                        />
                    ) : (
                    <div className="mobile-terminal-col-body" data-terminal-scroll="true" {...targetsDragScroll}>
                        {desktop && tile.id === 'equipped' && <div className="desktop-terminal-gear-heading"><span>SLOT</span><span>ITEM</span></div>}
                        {visibleTargets.length > 0
                            ? visibleTargets.map(renderTargetRow)
                            : <p className="mobile-terminal-empty">{emptyTargetsLabel || (tile.id === 'info' ? 'Tap an action on the left.' : 'No targets available.')}</p>}
                    </div>
                    )}
                </div>
            </div>
        </section>
    );
};

