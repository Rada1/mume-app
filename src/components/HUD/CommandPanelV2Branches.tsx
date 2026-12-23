/** @file CommandPanelV2Branches.tsx — Command and target branches for the V2 popup. */
import React from 'react';
import { createPortal } from 'react-dom';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { useUIStore } from '../../stores/useUIStore';
import { isDesktopTargetWorkspaceRequest } from '../../utils/popoverPanelUtils';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { CustomButton } from '../../types';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { getCommandActionTargetDisplayLabel, getCommandTargetSections, getObjectTargetSections } from '../../utils/commandTreeTargetSections';
import { isCommandTreeTransfer } from '../../utils/commandTreeTransfer';
import { isCommandTreeAccess } from '../../utils/commandTreeAccess';
import { isCommandTreeObservation } from '../../utils/commandTreeObservation';
import { isCommandTreeGetAction } from '../../utils/commandTreeGet';
import { isCommandTreePracticeAction } from '../../utils/commandTreePractice';
import { isCommandTreeReciteAction } from '../../utils/commandTreeRecite';
import { isCommandTreeShopAction } from '../../utils/commandTreeShop';
import { COMMAND_TREE_FOLLOW_BUTTON, COMMAND_TREE_LOOK_BUTTON, isCommandTreeMoveAction } from '../../utils/commandTreeMovement';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { getMovementPadSwipeCommand } from '../../utils/movementPadSwipeCommands';
import { getOnlineCommunicationTargets } from '../../utils/commandCommunication';
import { getPeopleFindCommands } from '../../utils/peopleFindCommands';
import { executeDefaultCommandTarget } from '../../hooks/commandDefaultTarget';
import { CommandTreeTransferTargets } from './CommandTreeTransferTargets';
import { CommandTreeAccessTargets } from './CommandTreeAccessTargets';
import { CommandTreeObservationTargets } from './CommandTreeObservationTargets';
import { CommandTreeGetTargets } from './CommandTreeGetTargets';
import { CommandTreePracticeTargets } from './CommandTreePracticeTargets';
import { CommandTreeReciteTargets } from './CommandTreeReciteTargets';
import { CommandTreeShopTargets } from './CommandTreeShopTargets';
import { MobileCommandTiles } from './MobileCommandTiles';
import { MobileTerminalDeckGrid, MobileTerminalPredictionRow } from './MobileTerminalDeck';
import { MobileTerminalSwipeTargets } from './MobileTerminalSwipeTargets';
import { MobileTerminalDeckPicker } from './MobileTerminalDeckPicker';
import { MobileGearWorkspace } from './MobileGearWorkspace';
import { MobileTerminalStrip } from './MobileTerminalStrip';
import { MobileTerminalBinder, type BindSlotKey } from './MobileTerminalBinder';
import { MobileTerminalEditPicker } from './MobileTerminalEditPicker';
import { MobileUtilityPopover } from './MobileUtilityPopover';
import { MobileChatPopover } from './MobileChatPopover';
import { MobilePeoplePopover } from './MobilePeoplePopover';
import { useTerminalDeckEditorStore } from '../../stores/useTerminalDeckEditorStore';
import type { SuggestedTerminalTile } from '../../utils/mobileTerminalSuggested';
import { CORE_SUGGESTED_TILE_KEYS } from '../../utils/mobileTerminalFixedTiles';
import { MobileTerminalShopPicker } from './MobileTerminalShopPicker';
import { MobilePracticeReport } from './MobilePracticeReport';
import { MobileTerminalLookSheet, MobileTerminalLookPad, getObserveReleaseCommand, type ObserveVerbId } from './MobileTerminalLookSheet';
import { MobileTerminalFleePad } from './MobileTerminalFleePad';
import { PromptCharacterActions } from './PromptCharacterActions';
import { MobileTerminalFollowPad } from './MobileTerminalFollowPad';
import { useMobileFleePad } from '../../hooks/useMobileFleePad';
import { MobileTerminalDirectionSheet } from './MobileTerminalDirectionSheet';
import { useMobileTerminalDeck } from '../../hooks/useMobileTerminalDeck';
import { useMobileTerminalGestures } from '../../hooks/useMobileTerminalGestures';
import { useMobileSlimMirror } from '../../hooks/useMobileSlimMirror';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useCommandPanelStore } from '../../stores/useCommandPanelStore';
import type { TerminalTileId } from '../../utils/mobileTerminalDeck';
import { MobileShopCommandMenu } from './MobileShopCommandMenu';
import { DesktopCommandCategoryCommands } from './DesktopCommandCategoryCommands';
import { isMobileCommandTargetless } from '../../utils/mobileCommandTiles';
import { useHeldCommandExecution } from '../../hooks/useHeldCommandExecution';
import { useHeldTargetFeedback } from '../../hooks/useHeldTargetFeedback';
import { parseKeyedSpellCommand } from '../../utils/magicKeyUtils';
import { CommandTreeMagicKeyTargets } from './CommandTreeMagicKeyTargets';
import { CommandTreeMovement } from './CommandTreeMovement';
import { CommandTreeHeldTargets } from './CommandTreeHeldTargets';
import { CommandTreeHeldDirectionActions } from './CommandTreeHeldDirectionActions';
import { CommandTreeTargetHeader } from './CommandTreeTargetHeader';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { CommandTreeAction } from './CommandTreeAction';
import { CommandPanelViews } from './CommandPanelViews';
import { OnlineCommandTargets } from '../Popovers/StandardMenu/OnlineCommandTargets';
import { getCommandTreeTargetPreview } from '../../utils/commandTreePreview';
import { CommandTargetMenuContext } from '../../context/CommandTargetMenuContext';
import { isCommandTreeSocial } from '../../utils/commandTreeSocial';
import { CommandTreeSocialTargets } from './CommandTreeSocialTargets';
import { DesktopCommandTargetPin } from './DesktopCommandTargetPin';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';

// --- Branch Layout Section ---
type BranchListRef = React.MutableRefObject<HTMLDivElement | null>;

export const CommandPanelV2Branches = ({
    controller, tree, branchListRef, isMobile, mobileReadabilitySplit, desktopCategoryId, atShop,
    menuHeader, onCommandExecuted
}: {
    controller: ReturnType<typeof useCommandTreeController>;
    tree: ReturnType<typeof useCommandTree>;
    branchListRef: BranchListRef;
    isMobile: boolean;
    mobileReadabilitySplit: boolean;
    desktopCategoryId:string|null;
    atShop:boolean;
    menuHeader?:React.ReactNode;
    onCommandExecuted: () => void;
}) => {
    const [heldCommand, setHeldCommand] = React.useState<CustomButton | null>(null);
    const [followTargetsOpen, setFollowTargetsOpen] = React.useState(false);
    const [followVerb, setFollowVerb] = React.useState<'follow' | 'pursue' | null>('follow');
    const followVerbRef = React.useRef<'follow' | 'pursue' | null>('follow');
    const [lookTargetsOpen, setLookTargetsOpen] = React.useState(false);
    const [activeLookVerb, setActiveLookVerb] = React.useState<ObserveVerbId>('look');
    const executeFleePad = React.useCallback((command: 'flee' | 'disengage' | 'escape') => {
        if (controller.isHelpMode) controller.executeHelp(command);
        else executeCommandPanelInput(controller.game, command);
        onCommandExecuted();
    }, [controller, onCommandExecuted]);
    const fleePad = useMobileFleePad(executeFleePad, controller.game.triggerHaptic);
    const activeLookVerbRef = React.useRef<ObserveVerbId>('look');
    const useTerminalDeck = useSettingsStore(state => isMobile && controller.game.gameState === 'playing' && state.retroMobileTerminalDeck);
    const mobileSlimMode = useSettingsStore(state => state.mobileSlimMode);
    const slimMirrored = useMobileSlimMirror(useTerminalDeck && mobileSlimMode);
    React.useEffect(() => {
        if (!followTargetsOpen || !useTerminalDeck) return;
        const onMove = (event: PointerEvent) => {
            if (!event.isPrimary) return;
            const element = document.elementFromPoint(event.clientX, event.clientY);
            if (!element?.closest('.mobile-terminal-observe-grid')) return;
            const verb = element.closest<HTMLElement>('[data-follow-command]')?.dataset.followCommand;
            const next = verb === 'follow' || verb === 'pursue' ? verb : null;
            if (followVerbRef.current !== next) {
                followVerbRef.current = next; setFollowVerb(next); controller.game.triggerHaptic(10);
                controller.game.setCommandPreview?.(next);
            }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, [controller.game, followTargetsOpen, useTerminalDeck]);
    const [mobileArranging,setMobileArranging] = React.useState(false);
    const [mobileCloseRequest,setMobileCloseRequest] = React.useState(0);
    React.useEffect(() => {
        if (!lookTargetsOpen || !useTerminalDeck) return;
        const onMove = (e: PointerEvent) => {
            if (!e.isPrimary) return;
            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-look-verb]');
            const nextVerb = hit?.dataset.lookVerb as ObserveVerbId | undefined;
            if (nextVerb && nextVerb !== activeLookVerbRef.current) {
                activeLookVerbRef.current = nextVerb;
                setActiveLookVerb(nextVerb);
                controller.game.triggerHaptic(10);
            }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, [controller.game, lookTargetsOpen, useTerminalDeck]);
    const terminalDeckMode = 'suggested' as const;
    const handleTerminalDeckMode = React.useCallback(() => {}, []);
    const [openTerminalTileId, setOpenTerminalTileId] = React.useState<TerminalTileId | null>(null);
    const [socialPickerOpen, setSocialPickerOpen] = React.useState(false);
    const [footerPanel, setFooterPanel] = React.useState<'gear' | 'people' | 'chat' | null>(null);
    const peopleLogOpen = usePinnedGearReportStore(state => state.peopleOpen);
    const [peopleView, setPeopleView] = React.useState<'group' | 'find'>('group');
    const [abilitiesPickerOpen, setAbilitiesPickerOpen] = React.useState(false);
    const savedSocialRef = React.useRef<{ groupId: string; command: string | null }>({ groupId: 'all', command: null });
    const [terminalBindMode, setTerminalBindMode] = React.useState(false);
    const [bindingTileId, setBindingTileId] = React.useState<TerminalTileId | null>(null);
    const [bindingSlot, setBindingSlot] = React.useState<BindSlotKey>('right');
    const [editingTileIndex, setEditingTileIndex] = React.useState<number | null>(null);
    const [editingCommandTile, setEditingCommandTile] = React.useState<SuggestedTerminalTile | null>(null);
    const setDeckSlot = useTerminalDeckEditorStore(state => state.setSlot);
    const setDeckBinding = useTerminalDeckEditorStore(state => state.setBinding);
    const terminalDeck = useMobileTerminalDeck(controller, tree, useTerminalDeck ? openTerminalTileId : null);
    const terminalGestures = useMobileTerminalGestures({
        tiles: terminalDeck.tiles,
        getSwipeCommand: terminalDeck.getSwipeCommand,
        getTileTargets: terminalDeck.getTileTargets,
        getValidTargetsForCommand: terminalDeck.getValidTargetsForCommand,
        onExecuteQuick: (button, event, tileId) => {
            terminalDeck.executeQuick(button, event, tileId);
            onCommandExecuted();
        },
        onExecutePair: (button, target, event) => {
            terminalDeck.executePair(button, target, event);
            onCommandExecuted();
        },
        onRememberAction: terminalDeck.rememberAction,
        onSyncAbilities: terminalDeck.syncAbilitiesIfNeeded,
        onOpenShop: () => {
            if (isMobile && atShop && tree.command && isCommandTreeShopAction(tree.command)) {
                tree.clearCommand();
                controller.shop.closeWorkspace();
                return;
            }
            const commandPanel = useCommandPanelStore.getState();
            commandPanel.requestShopOpen();
            commandPanel.requestTargetSection('shop');
        },
        onOpenPractice: () => {
            const commandPanel = useCommandPanelStore.getState();
            commandPanel.requestPracticeOpen();
            commandPanel.requestTargetSection('practice');
        },
        onOpenReplyHistory: () => {
            setFooterPanel('chat'); setSocialPickerOpen(false);
            if (terminalGestures.openTileId !== 'chat') terminalGestures.openPicker('chat', 'all');
            terminalGestures.setSelectedCommand(null);
        },
        haptic: controller.game.triggerHaptic,
    });
    const gearToggleRequest = useCommandPanelStore(state => state.gearToggleRequest);
    const handledGearToggle = React.useRef(gearToggleRequest);
    React.useEffect(() => {
        if (handledGearToggle.current === gearToggleRequest) return;
        handledGearToggle.current = gearToggleRequest;
        if (!useTerminalDeck) return;
        if (footerPanel === 'gear') { setFooterPanel(null); terminalGestures.closePicker(); return; }
        if (tree.quick) tree.setQuick(null);
        setTerminalBindMode(false); setBindingTileId(null); setEditingTileIndex(null); setEditingCommandTile(null);
        if (mobileShopOpen) { tree.clearCommand(); controller.shop.closeWorkspace(); }
        if (mobilePracticeOpen) { tree.clearCommand(); controller.practice.setOpen(false); }
        if (!isDesktopTargetWorkspaceRequest(controller.ui.popoverState)) controller.ui.setPopoverState(null);
        setFooterPanel('gear'); setAbilitiesPickerOpen(false); setSocialPickerOpen(false);
        terminalGestures.openPicker('inventory');
    }, [gearToggleRequest]);
    const utilityToggleRequest = useCommandPanelStore(state => state.utilityToggleRequest);
    const handledUtilityToggle = React.useRef(utilityToggleRequest?.id || 0);
    React.useEffect(() => {
        if (!utilityToggleRequest || handledUtilityToggle.current === utilityToggleRequest.id) return;
        handledUtilityToggle.current = utilityToggleRequest.id;
        if (!useTerminalDeck) return;
        const requested = utilityToggleRequest.panel;
        const panel = requested === 'chat' ? 'chat' : 'people';
        const nextPeopleView = requested === 'group' ? 'group' : 'find';
        if (footerPanel === panel && (panel === 'chat' || nextPeopleView === peopleView)) {
            if (utilityToggleRequest.openOnly) return;
            if (panel === 'people') usePinnedGearReportStore.getState().setPeopleOpen(false);
            setFooterPanel(null); setSocialPickerOpen(false); terminalGestures.closePicker(); return;
        }
        if (panel === 'people' && footerPanel === 'people') {
            setPeopleView(nextPeopleView);
            if (nextPeopleView === 'find') executeCommandPanelInput(controller.game, 'who', true, true, false, true);
            return;
        }
        if (tree.quick) tree.setQuick(null);
        setTerminalBindMode(false); setBindingTileId(null); setEditingTileIndex(null); setEditingCommandTile(null);
        if (mobileShopOpen) { tree.clearCommand(); controller.shop.closeWorkspace(); }
        if (mobilePracticeOpen) { tree.clearCommand(); controller.practice.setOpen(false); }
        if (!isDesktopTargetWorkspaceRequest(controller.ui.popoverState)) controller.ui.setPopoverState(null);
        setFooterPanel(panel); setAbilitiesPickerOpen(false); setSocialPickerOpen(false);
        usePinnedGearReportStore.getState().setPeopleOpen(panel === 'people');
        if (panel === 'people') setPeopleView(nextPeopleView);
        if (panel === 'people' && nextPeopleView === 'find') executeCommandPanelInput(controller.game, 'who', true, true, false, true);
        if (panel === 'chat') terminalGestures.openPicker('chat');
        else terminalGestures.closePicker();
    }, [utilityToggleRequest]);
    React.useEffect(() => {
        if (footerPanel === 'people' && !peopleLogOpen) { setFooterPanel(null); terminalGestures.closePicker(); }
    }, [footerPanel, peopleLogOpen, terminalGestures.closePicker]);
    const keyboardWasOpen = React.useRef(Boolean(controller.game.viewport?.isKeyboardOpen));
    React.useEffect(() => {
        const open = Boolean(controller.game.viewport?.isKeyboardOpen);
        if (keyboardWasOpen.current && !open && footerPanel === 'chat') {
            setFooterPanel(null); setSocialPickerOpen(false); terminalGestures.closePicker();
        }
        keyboardWasOpen.current = open;
    }, [controller.game.viewport?.isKeyboardOpen, footerPanel, terminalGestures.closePicker]);
    React.useEffect(() => {
        setOpenTerminalTileId(terminalGestures.openTileId || terminalGestures.activeSwipe?.tile.id || null);
    }, [terminalGestures.openTileId, terminalGestures.activeSwipe?.tile.id]);
    React.useEffect(() => {
        if (terminalGestures.isHoldingPicker && terminalGestures.pickerTile) setAbilitiesPickerOpen(false);
    }, [terminalGestures.isHoldingPicker, terminalGestures.pickerTile]);
    const livePickerTile = terminalGestures.pickerTile
        ? ('suggestedKey' in terminalGestures.pickerTile && typeof terminalGestures.pickerTile.suggestedKey === 'string'
            ? terminalDeck.fixedTiles.find(entry => entry.suggestedKey === (terminalGestures.pickerTile as SuggestedTerminalTile).suggestedKey)
                || terminalDeck.suggestedTiles.find(entry => entry.suggestedKey === (terminalGestures.pickerTile as SuggestedTerminalTile).suggestedKey)
                || terminalGestures.pickerTile
            : terminalDeck.tiles.find(entry => entry.id === terminalGestures.pickerTile!.id) || terminalGestures.pickerTile)
        : (terminalGestures.activeGroupId !== 'all'
            ? terminalDeck.fixedTiles.find(entry => entry.suggestedKey === `fixed-${terminalGestures.activeGroupId}`)
            : null);
    const openTerminalTile = useTerminalDeck && !terminalBindMode && terminalGestures.openTileId
        ? livePickerTile || terminalDeck.tiles.find(entry => entry.id === terminalGestures.openTileId) || null
        : null;
    const abilitiesTile = React.useMemo(() => {
        const skills = terminalDeck.tiles.find(tile => tile.id === 'skills');
        const spells = terminalDeck.tiles.find(tile => tile.id === 'spells');
        return skills ? { ...skills, label: 'Abilities', commands: [...skills.commands, ...(spells?.commands || [])] } : null;
    }, [terminalDeck.tiles]);
    const findPeopleTile = React.useMemo(() => {
        const info = terminalDeck.tiles.find(tile => tile.id === 'info');
        const chat = terminalDeck.tiles.find(tile => tile.id === 'chat');
        return info ? { ...info, label: 'Online', commands: getPeopleFindCommands(info.commands, chat?.commands || [], true) } : null;
    }, [terminalDeck.tiles]);
    const findPeopleTargets = React.useMemo<CommandActionTargetEntry[]>(() => getOnlineCommunicationTargets(controller.game.whoList || []), [controller.game.whoList]);
    const bindingTerminalTile = null;
    const liveEditingTile = editingCommandTile && (terminalDeck.editableTiles.find(tile => tile.suggestedKey === editingCommandTile.suggestedKey)
        || terminalDeck.suggestedTiles.find(tile => tile.suggestedKey === editingCommandTile.suggestedKey) || editingCommandTile);
    const activeTerminalSwipe = useTerminalDeck && !terminalBindMode && !openTerminalTile ? terminalGestures.activeSwipe : null;
    const showTerminalSwipeTargets = Boolean(activeTerminalSwipe?.showTargets);
    const heldCommandSent = React.useRef(false);
    const heldSocialRelease = React.useRef<(() => void) | null>(null);
    const targetFeedback = useHeldTargetFeedback(controller.game.triggerHaptic);
    const heldController = useHeldCommandExecution(controller,heldCommand,heldCommandSent,targetFeedback.sent);
    const followButton = React.useMemo(() => followVerb === 'pursue'
        ? { ...COMMAND_TREE_FOLLOW_BUTTON, label: 'Pursue', command: 'pursue %n' }
        : COMMAND_TREE_FOLLOW_BUTTON, [followVerb]);
    const followTree = React.useMemo(() => ({ ...tree, targetsFor: (button: CustomButton) =>
        tree.targetsFor(button === followButton ? COMMAND_TREE_FOLLOW_BUTTON : button) }), [tree, followButton]);
    const followController = useHeldCommandExecution(controller, followButton, heldCommandSent, alreadyHaptic => {
        targetFeedback.sent(alreadyHaptic);
        setFollowTargetsOpen(false);
        controller.game.setCommandPreview?.(null);
        onCommandExecuted();
    });
    const lookController = useHeldCommandExecution(controller, COMMAND_TREE_LOOK_BUTTON, heldCommandSent, alreadyHaptic => {
        targetFeedback.sent(alreadyHaptic);
        setLookTargetsOpen(false);
        controller.game.setCommandPreview?.(null);
        onCommandExecuted();
    });
    const [heldDirection, setHeldDirection] = React.useState<string | null>(null);
    React.useEffect(() => {
        setHeldCommand(null);
        setHeldDirection(null);
        setFollowTargetsOpen(false);
        setLookTargetsOpen(false);
    }, [tree.group]);
    const { game } = controller;
    const tutorialCommand = useTutorialHintCommand();
    const mobileShopOpen = isMobile && atShop && Boolean(tree.command && isCommandTreeShopAction(tree.command));
    const wasShopBrowsing = React.useRef(controller.shop.browsing);
    React.useEffect(() => {
        if (wasShopBrowsing.current && !controller.shop.browsing && mobileShopOpen) tree.clearCommand();
        wasShopBrowsing.current = controller.shop.browsing;
    }, [controller.shop.browsing, mobileShopOpen, tree.clearCommand]);
    const mobilePracticeOpen = isMobile && Boolean(tree.command && isCommandTreePracticeAction(tree.command));
    const isBashTargetCommand = Boolean(tree.command && /^bash\s+%n(?:\||\s|$)/i.test(tree.command.command.trim()));
    const isOnlinePlayerTargetCommand = Boolean(tree.command && /^(?:tell|whois)\b/i.test(tree.command.command.trim()));
    const isTellTargetCommand = Boolean(tree.command && /^tell\b/i.test(tree.command.command.trim()));
    const canUseTemporaryTargetMenu = mobileReadabilitySplit && isMobile;
    const currentTargetEntries = tree.targets.filter(entry => entry.scope === 'global');
    const hasSelectedTargetBranch = Boolean(tree.command && (parseKeyedSpellCommand(tree.command.command) || /%n/.test(tree.command.command) || currentTargetEntries.length > 0
        || isCommandTreeTransfer(tree.command) || isCommandTreeAccess(tree.command) || isCommandTreeObservation(tree.command)
        || isCommandTreeGetAction(tree.command) || isCommandTreeShopAction(tree.command) || isCommandTreePracticeAction(tree.command)
        || isCommandTreeReciteAction(tree.command) || isCommandTreeSocial(tree.command)));
    const heldTargetlessCommand = Boolean(heldCommand && isMobileCommandTargetless(heldCommand));
    const mapInputEnabled = false;
    const showCommandMovement = canUseTemporaryTargetMenu && (!heldCommand || heldTargetlessCommand)
        && (!openTerminalTile || footerPanel === 'people') && !showTerminalSwipeTargets
        && (mobileArranging || heldTargetlessCommand || !hasSelectedTargetBranch);
    const showMovementMap = mobileReadabilitySplit && isMobile
        && ((useTerminalDeck && !mobileShopOpen && !mobilePracticeOpen) || showCommandMovement || Boolean(tree.command && isCommandTreeMoveAction(tree.command) && !heldCommand));
    const beginDirectionHold = React.useCallback((direction: string) => {
        setHeldCommand(null);
        setHeldDirection(direction);
    }, []);
    const endDirectionHold = React.useCallback((direction: string) => {
        setHeldDirection(current => current === direction ? null : current);
    }, []);
    const beginLookHold = React.useCallback(() => {
        if (!canUseTemporaryTargetMenu) return;
        heldCommandSent.current = false;
        activeLookVerbRef.current = 'look';
        setActiveLookVerb('look');
        setHeldDirection(null);
        setHeldCommand(null);
        setFollowTargetsOpen(false);
        setLookTargetsOpen(true);
        controller.game.setCommandPreview?.('look');
    }, [canUseTemporaryTargetMenu, controller.game]);
    const endLookHold = React.useCallback((canceled: boolean) => {
        const command = getObserveReleaseCommand(activeLookVerbRef.current, heldCommandSent.current, canceled);
        if (command) {
            controller.game.triggerHaptic(16);
            if (controller.isHelpMode) controller.executeHelp(command);
            else {
                const selected = useUIStore.getState().selectedTarget;
                const target = selected?.context || selected?.keyword;
                executeCommandPanelInput(controller.game, target && /^(?:look|consider|examine|track)$/.test(command) ? `${command} ${target}` : command);
            }
            onCommandExecuted();
        }
        activeLookVerbRef.current = 'look';
        setActiveLookVerb('look');
        setLookTargetsOpen(false);
        controller.game.setCommandPreview?.(null);
    }, [controller, onCommandExecuted]);
    const lookClick = React.useCallback(() => {
        if (lookTargetsOpen) { setLookTargetsOpen(false); controller.game.setCommandPreview?.(null); return; }
        if (controller.isHelpMode) { controller.executeHelp('look'); return; }
        const selected = useUIStore.getState().selectedTarget;
        executeCommandPanelInput(controller.game, selected?.context || selected?.keyword ? `look ${selected.context || selected.keyword}` : 'look');
        onCommandExecuted();
    }, [controller, lookTargetsOpen, onCommandExecuted]);
    const beginFollowHold = React.useCallback(() => {
        if (!canUseTemporaryTargetMenu) return;
        heldCommandSent.current = false;
        followVerbRef.current = 'follow'; setFollowVerb('follow');
        setHeldDirection(null);
        setHeldCommand(null);
        setFollowTargetsOpen(true);
        controller.game.setCommandPreview?.('follow');
    }, [canUseTemporaryTargetMenu, controller.game]);
    const endFollowHold = React.useCallback((canceled: boolean) => {
        if (!canceled && !heldCommandSent.current && followVerbRef.current === 'pursue' && useTerminalDeck) {
            controller.game.triggerHaptic(16);
            if (controller.isHelpMode) controller.executeHelp('pursue');
            else {
                const selected = useUIStore.getState().selectedTarget;
                executeCommandPanelInput(controller.game, selected?.context || selected?.keyword ? `pursue ${selected.context || selected.keyword}` : 'pursue');
            }
            onCommandExecuted();
        }
        setFollowTargetsOpen(false);
        controller.game.setCommandPreview?.(null);
    }, [controller, onCommandExecuted, useTerminalDeck]);
    const swipeHoldKind = React.useRef<'look' | 'follow' | null>(null);
    const beginGridSwipeHold = (cell: string, command: string): boolean => {
        if (!canUseTemporaryTargetMenu) return false;
        if (cell === 'look' && ['examine', 'consider', 'watch', 'track', 'scout'].includes(command)) {
            beginLookHold();
            activeLookVerbRef.current = command as ObserveVerbId;
            setActiveLookVerb(command as ObserveVerbId);
            swipeHoldKind.current = 'look';
            return true;
        }
        if (cell === 'follow' && command === 'pursue') {
            beginFollowHold();
            followVerbRef.current = 'pursue';
            setFollowVerb('pursue');
            swipeHoldKind.current = 'follow';
            return true;
        }
        return false;
    };
    const endGridSwipeHold = (canceled: boolean) => {
        if (swipeHoldKind.current === 'look') endLookHold(canceled);
        if (swipeHoldKind.current === 'follow') endFollowHold(canceled);
        swipeHoldKind.current = null;
    };
    const followClick = React.useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        if (followTargetsOpen) {
            setFollowTargetsOpen(false);
            controller.game.setCommandPreview?.(null);
            return;
        }
        if (controller.isHelpMode) {
            controller.executeHelp('follow');
            return;
        }
        if (tutorialCommand?.startsWith('follow ') && canUseTemporaryTargetMenu) {
            beginFollowHold();
            return;
        }
        if (executeDefaultCommandTarget(controller, COMMAND_TREE_FOLLOW_BUTTON,
            tree.targetsFor(COMMAND_TREE_FOLLOW_BUTTON) || [], event, useUIStore.getState().selectedTarget)) onCommandExecuted();
    }, [controller, followTargetsOpen, onCommandExecuted, tree.targetsFor, tutorialCommand, canUseTemporaryTargetMenu, beginFollowHold]);
    const bashTargetSections = isBashTargetCommand ? [
        ...(currentTargetEntries.length ? [{label:'Current Target',emptyLabel:'',entries:currentTargetEntries}] : []),
        {label:'Room Entities',emptyLabel:'No room entities available.',entries:tree.targets.filter(entry=>entry.scope==='room'&&['players','npcs'].includes(entry.group)&&entry.category!=='cat-exit')},
        {label:'Doors',emptyLabel:'No doors available.',entries:tree.targets.filter(entry=>entry.category==='cat-exit'&&entry.hasDoor===true)}
    ] : [];
    const objectTargetSections = tree.targets.length && tree.targets.every(entry=>['objects','inventory','worn'].includes(entry.group))
        ? getObjectTargetSections(tree.targets) : [];
    const commandTargetSections = getCommandTargetSections(tree.targets, true);
    const previewTarget = (entry: CommandActionTargetEntry) => {
        if (tree.command) controller.game.setCommandPreview?.(getCommandTreeTargetPreview(tree.command.command, entry.context, entry.parentNoun));
        if (entry.id === 'command-panel-self') controller.previewTargetContext('self');
        else if (entry.id === 'command-panel-room') controller.previewTargetContext('room');
        else controller.previewEntity(entry);
    };
    const renderTarget = (entry: CommandActionTargetEntry, displayLabel = entry.id === 'command-panel-self' ? 'Self' : getCommandActionTargetDisplayLabel(entry)) => {
        const row = <div
        onPointerEnter={event => { if (event.pointerType === 'mouse') previewTarget(entry); }}
        onFocus={event => { if (event.target instanceof Element && event.target.matches(':focus-visible')) previewTarget(entry); }}>
        <CommandTreeAction targetLabel={displayLabel} targetGearRow={entry.gearRow}
            controller={controller} button={tree.command!} targetState={{x:0,y:0,type:'menu',setId:entry.category,category:entry.category,context:entry.context,keyword:entry.keyword,displayName:entry.group === 'objects' && entry.scope === 'room' ? entry.label : displayLabel,entityId:entry.id,parentNoun:entry.parentNoun,hasDoor:entry.hasDoor}}/>
    </div>;
        return !isMobile && tree.command ? <DesktopCommandTargetPin key={entry.id} characterName={game.characterName} command={tree.command.command} entry={entry}>{row}</DesktopCommandTargetPin> : <React.Fragment key={entry.id}>{row}</React.Fragment>;
    };
    const targetBranches = <CommandTargetMenuContext.Provider value={true}>
        {!heldCommand && !heldDirection && tree.command && parseKeyedSpellCommand(tree.command.command)
            && <CommandTreeMagicKeyTargets controller={controller} button={tree.command} onCommandExecuted={onCommandExecuted}/>}
        {heldCommand && canUseTemporaryTargetMenu && <CommandTreeHeldTargets key={heldCommand.id} controller={heldController}
            tree={tree} button={heldCommand} heldSocialRelease={heldSocialRelease} onCommandExecuted={() => {heldCommandSent.current=true;targetFeedback.sent();setMobileCloseRequest(value=>value+1);onCommandExecuted();}}/>}
        {!heldCommand && !heldDirection && tree.command && !isCommandTreeSocial(tree.command) && !parseKeyedSpellCommand(tree.command.command) && !isCommandTreeTransfer(tree.command) && !isCommandTreeAccess(tree.command) && !isCommandTreeObservation(tree.command) && !isCommandTreeGetAction(tree.command) && !isCommandTreeShopAction(tree.command) && !isCommandTreePracticeAction(tree.command) && !isCommandTreeReciteAction(tree.command) && (/%n/.test(tree.command.command) || currentTargetEntries.length > 0 || (!mobileReadabilitySplit && tree.targets.length > 0)) && <section className={`command-tree-branch terminal-inline-popover${canUseTemporaryTargetMenu ? ' is-ability-side-branch' : ''}`} aria-label={`Targets for ${tree.command.label}`}>
            <CommandTreeTargetHeader/>
            {!isOnlinePlayerTargetCommand && (isBashTargetCommand ? bashTargetSections.map(section=><CommandTreeCollapsibleSection key={section.label} label={section.label}>
                <div className="command-tree-section-commands" role="group" aria-label={`${section.label} targets`} tabIndex={0}>
                    {section.entries.map(entry=>renderTarget(entry,entry.category==='cat-exit'?`${entry.doorName||'Door'} (${entry.label})`:entry.label))}
                    {!section.entries.length&&<p className="command-tree-section-empty">{section.emptyLabel}</p>}
                </div>
            </CommandTreeCollapsibleSection>) : objectTargetSections.length ? objectTargetSections.map(section=><CommandTreeCollapsibleSection key={section.label} label={section.label}>
                <div className="command-tree-section-commands" role="group" aria-label={`${section.label} targets`} tabIndex={0}>{section.entries.map(entry => renderTarget(entry))}</div>
            </CommandTreeCollapsibleSection>) : commandTargetSections.map(section=><CommandTreeCollapsibleSection key={section.label} label={section.label}>
                <div className="command-tree-section-commands" role="group" aria-label={`${section.label} targets`} tabIndex={0}>{section.entries.map(entry=>renderTarget(entry))}</div>
            </CommandTreeCollapsibleSection>))}
            {isTellTargetCommand && Boolean(game.groupMembers?.length) && <CommandTreeCollapsibleSection label="Group">
                <button type="button" data-menu-item="true" className="command-tree-row" onClick={() => controller.communication.handleCommand('tell group')}>Group</button>
            </CommandTreeCollapsibleSection>}
            {isOnlinePlayerTargetCommand && <CommandTreeCollapsibleSection label="Online Players">
                <OnlineCommandTargets hideHeader open namesOnly={isOnlinePlayerTargetCommand} excludedNames={isTellTargetCommand ? [game.characterName || ''] : []}
                    renderEntry={!isMobile && tree.command ? (entry, row) => <DesktopCommandTargetPin key={entry.id} characterName={game.characterName} command={tree.command!.command} entry={entry}>{row}</DesktopCommandTargetPin> : undefined}
                    onPreviewTarget={entry => {
                        if (tree.command) controller.game.setCommandPreview?.(getCommandTreeTargetPreview(tree.command.command, entry.context));
                        controller.previewEntity(entry);
                    }}
                    onSelect={entry => {
                        if (isTellTargetCommand) {
                            controller.communication.handleCommand(`tell ${entry.context}`);
                            onCommandExecuted();
                            return;
                        }
                        controller.dismissOutputs();
                        controller.requestWhois(entry);
                        onCommandExecuted();
                    }}/>
            </CommandTreeCollapsibleSection>}
            {!tree.targets.length && !isBashTargetCommand && !isOnlinePlayerTargetCommand && <p>No available targets.</p>}
        </section>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeSocial(tree.command) && <CommandTreeSocialTargets key={tree.command.id} controller={controller} button={tree.command} targets={tree.targets} onCommandExecuted={onCommandExecuted} desktopPin={!isMobile && desktopCategoryId==='social'}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeTransfer(tree.command) && <CommandTreeTransferTargets key={tree.command.id} controller={controller} tree={tree} command={tree.command}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeReciteAction(tree.command) && <CommandTreeReciteTargets key={tree.command.id} controller={controller} tree={tree} command={tree.command} targets={tree.targets} onCommandExecuted={onCommandExecuted}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeGetAction(tree.command) && <CommandTreeGetTargets key={tree.command.id} controller={controller} button={tree.command} targets={tree.targets}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeAccess(tree.command) && <CommandTreeAccessTargets controller={controller} button={tree.command} targets={tree.targets} onCommandExecuted={onCommandExecuted}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreeObservation(tree.command) && <CommandTreeObservationTargets controller={controller} button={tree.command} targets={tree.targets}/>}
        {!heldCommand && !heldDirection && tree.command && isCommandTreePracticeAction(tree.command) && !(useTerminalDeck && mobilePracticeOpen) && <CommandTreePracticeTargets controller={controller}/>}
        {!heldCommand && !heldDirection && tree.command && atShop && isCommandTreeShopAction(tree.command) && !(useTerminalDeck && mobileShopOpen) && <CommandTreeShopTargets controller={controller} command={tree.command} onCommandExecuted={mobileShopOpen ? undefined : onCommandExecuted}/>}
    </CommandTargetMenuContext.Provider>;
    const useLandscapeTargetLane = mobileReadabilitySplit && isMobile && game.viewport?.isLandscape === true
        && !isCommandTreeSocial(heldCommand || tree.command);

    return <CommandPanelViews communication={controller.communication}>
        {controller.isHelpMode && <p className="command-tree-hint">Choose an action to inspect its help.</p>}
        <div ref={branchListRef} className={`command-tree-branches${slimMirrored ? ' is-slim-mirrored' : ''}`} onClickCapture={isMobile ? targetFeedback.recordClick : undefined} data-mobile-tile-target-lane={isMobile || undefined} data-has-main-branch={isMobile || tree.group !== null ? 'true' : 'false'} onMouseLeave={tree.cancelPreview}>
            {useTerminalDeck && (
                <div className="mobile-terminal-top-rows">
                <MobileTerminalPredictionRow suggestions={terminalDeck.suggestedTiles.filter(tile => !CORE_SUGGESTED_TILE_KEYS.has(tile.suggestedKey))}
                    activeSwipe={activeTerminalSwipe} swipeFeedback={terminalGestures.swipeFeedback} bindMode={terminalBindMode} handlers={terminalGestures.handlers} getFoodQuickTarget={terminalDeck.getFoodQuickTarget} />
                <MobileTerminalStrip
                    controller={controller}
                    character={terminalDeck.character}
                    deckMode={terminalDeckMode}
                    onChangeDeckMode={handleTerminalDeckMode}
                    bindMode={terminalBindMode}
                    editingTile={bindingTerminalTile}
                    selectedSlot={bindingSlot}
                    onEnterBind={() => {
                        const held = terminalGestures.pickerTile;
                        const selected = held && 'suggestedKey' in held ? held as SuggestedTerminalTile : null;
                        terminalGestures.markRightHandFired(); terminalGestures.closePicker();
                        if (!isDesktopTargetWorkspaceRequest(controller.ui.popoverState)) controller.ui.setPopoverState(null);
                        setEditingCommandTile(selected); setEditingTileIndex(null); setTerminalBindMode(true); setBindingTileId(null);
                    }}
                    onExitBind={() => { setTerminalBindMode(false); setBindingTileId(null); setEditingCommandTile(null); setEditingTileIndex(null); }}
                    onBackToTiles={() => setBindingTileId(null)}
                    onClearSlot={() => { if (bindingTerminalTile) terminalDeck.clearTileSlot(bindingTerminalTile, bindingSlot); }}
                    onResetTile={() => { if (bindingTerminalTile) terminalDeck.resetTileBindings(bindingTerminalTile); }}
                />
                </div>
            )}
            {bindingTerminalTile && (
                <MobileTerminalBinder
                    tile={bindingTerminalTile}
                    selectedSlot={bindingSlot}
                    onSelectSlot={setBindingSlot}
                    onAssignCommand={(slot, cmd) => {
                        controller.game.triggerHaptic(12);
                        terminalDeck.assignTileSlot(bindingTerminalTile, slot, cmd);
                    }}
                />
            )}
            {terminalBindMode && (editingTileIndex !== null || liveEditingTile) && <MobileTerminalEditPicker
                key={liveEditingTile?.suggestedKey || `slot-${editingTileIndex}`} tile={liveEditingTile || undefined}
                choices={terminalDeck.editableTiles} onChooseTile={option => {
                    if (editingTileIndex !== null) {
                        const slotKey = terminalDeck.fixedTiles[editingTileIndex]?.suggestedKey ?? editingTileIndex;
                        setDeckSlot(terminalDeck.character, slotKey, option.suggestedKey);
                    }
                    setEditingTileIndex(null); controller.game.triggerHaptic(12);
                }} onAssign={(slot, command) => {
                    if (!liveEditingTile) return;
                    const swipes = { ...liveEditingTile.button.swipeCommands };
                    for (const direction of Object.keys(swipes) as Array<Exclude<BindSlotKey, 'center'>>) if (swipes[direction] === command.command) delete swipes[direction];
                    if (slot !== 'center') swipes[slot] = command.command;
                    setDeckBinding(terminalDeck.character, liveEditingTile.suggestedKey, {
                        center: slot === 'center' ? command.command : liveEditingTile.button.command, swipes
                    });
                    controller.game.triggerHaptic(12);
                }} />}
            {useTerminalDeck && mobileShopOpen && !bindingTerminalTile && (() => {
                const shopPicker = <MobileTerminalShopPicker
                    controller={controller}
                    selected={tree.command!}
                    onSelect={tree.chooseCommand}
                    onClose={() => { tree.clearCommand(); controller.shop.closeWorkspace(); }}
                />;
                const logSlot = document.querySelector<HTMLElement>('.app-container.is-mobile.retro-mobile-terminal-deck:has(:is(#portrait-panel-toggles, #landscape-panel-toggles))') || document.getElementById('mobile-people-log-view-slot');
                return logSlot ? createPortal(shopPicker, logSlot) : shopPicker;
            })()}
            {useTerminalDeck && mobilePracticeOpen && !bindingTerminalTile && (() => {
                const slot = document.querySelector<HTMLElement>('.app-container.is-mobile.retro-mobile-terminal-deck:has(:is(#portrait-panel-toggles, #landscape-panel-toggles))') || document.getElementById('mobile-people-log-view-slot');
                return slot ? createPortal(<MobilePracticeReport
                    controller={controller}
                    onClose={() => { tree.clearCommand(); controller.practice.setOpen(false); }}
                />, slot) : null;
            })()}
            {footerPanel === 'gear' && openTerminalTile && !bindingTerminalTile && !mobileShopOpen && !mobilePracticeOpen && (
                <MobileGearWorkspace onClose={() => { setFooterPanel(null); terminalGestures.closePicker(); }} />
            )}
            {footerPanel === 'people' && peopleLogOpen && !mobilePracticeOpen && (() => {
                const slot = document.querySelector<HTMLElement>('.app-container.is-mobile.retro-mobile-terminal-deck:has(:is(#portrait-panel-toggles, #landscape-panel-toggles))') || document.getElementById('mobile-people-log-view-slot');
                return slot ? createPortal(<MobilePeoplePopover
                    view={peopleView === 'group' ? 'group' : 'online'}
                    members={terminalDeck.getTileTargets('group')}
                    selfName={controller.game.characterName || ''}
                    selfStats={controller.vitals.stats}
                    selfRoom={controller.game.roomName || ''}
                    found={findPeopleTargets}
                    whoLines={controller.game.whoLines || []}
                    whereLines={controller.ui.whereLines || []}
                    onPeopleTab={tab => executeCommandPanelInput(controller.game, tab === 'online' ? 'who' : 'where', true, true, false, true)}
                    groupCommands={terminalDeck.tiles.find(tile => tile.id === 'group')?.commands || []}
                    findCommands={findPeopleTile?.commands || []}
                    validTargets={button => terminalDeck.getValidTargetsForCommand('group', button)}
                    onSelectMember={() => controller.game.triggerHaptic(16)}
                    onAction={(button, target, event) => {
                        controller.game.triggerHaptic(16);
                        terminalDeck.executePair(button, target, event);
                    }}
                />, slot) : null;
            })()}
            {footerPanel !== 'gear' && (footerPanel !== 'people' || Boolean(openTerminalTile && openTerminalTile.id !== 'group')) && (openTerminalTile || socialPickerOpen) && !bindingTerminalTile && !mobileShopOpen && !mobilePracticeOpen && (
                <MobileUtilityPopover panel={footerPanel === 'chat' ? footerPanel : null}
                    onClose={() => { setFooterPanel(null); setSocialPickerOpen(false); terminalGestures.closePicker(); }}>
                {footerPanel === 'chat' && openTerminalTile ? <MobileChatPopover controller={controller} tile={openTerminalTile}
                    getTargets={button => terminalDeck.getValidTargetsForCommand('chat', button)}
                    onQuick={(button, event) => { controller.game.triggerHaptic(16); terminalDeck.executeQuick(button, event, 'chat'); }}
                    onPair={(button, target, event) => { controller.game.triggerHaptic(16); terminalDeck.executePair(button, target, event); }}
                    onClose={() => { setFooterPanel(null); terminalGestures.closePicker(); }} /> : <MobileTerminalDeckPicker
                    controller={controller}
                    getSwipeCommand={terminalDeck.getSwipeCommand}
                    activeSwipeDirection={terminalGestures.pickerDirection}
                    deckMode={terminalDeckMode}
                    forceList={footerPanel === 'chat' || mobileSlimMode}
                    fullHeightLandscape={!footerPanel}
                    tile={socialPickerOpen ? terminalDeck.socialTile : abilitiesPickerOpen && abilitiesTile ? abilitiesTile : terminalGestures.pickerTile?.pickerFromPrediction ? { ...openTerminalTile!, pickerFromPrediction: true } : openTerminalTile!}
                    hideAbilityFilters={!abilitiesPickerOpen && (openTerminalTile?.id === 'skills' || openTerminalTile?.id === 'spells')}
                    isSocial={socialPickerOpen}
                    targets={terminalDeck.getTileTargets(socialPickerOpen ? 'chat' : openTerminalTile!.id)}
                    activeGroupId={terminalGestures.activeGroupId}
                    onSelectGroup={groupId => {
                        if (socialPickerOpen) savedSocialRef.current.groupId = groupId;
                        terminalGestures.setActiveGroupId(groupId);
                    }}
                    selectedCommand={terminalGestures.selectedCommand}
                    onSelectCommand={cmd => {
                        if (socialPickerOpen) savedSocialRef.current.command = cmd?.command ?? null;
                        terminalGestures.setSelectedCommand(cmd);
                    }}
                    selectedTarget={terminalGestures.selectedTarget}
                    onSelectTarget={terminalGestures.setSelectedTarget}
                    hoveringClose={terminalGestures.hoveringClose}
                    hoveringCancel={terminalGestures.hoveringCancel}
                    hoveredCommand={terminalGestures.hoveredCommand}
                    isDragging={terminalGestures.isHoldingPicker}
                    getValidTargetsForCommand={terminalDeck.getValidTargetsForCommand}
                    onExecuteQuick={(button, event) => {
                        const pickerKey = terminalGestures.pickerTile && 'suggestedKey' in terminalGestures.pickerTile && typeof terminalGestures.pickerTile.suggestedKey === 'string' ? terminalGestures.pickerTile.suggestedKey : openTerminalTile?.id;
                        terminalDeck.rememberAction(pickerKey, button);
                        terminalGestures.markRightHandFired(); controller.game.triggerHaptic(16); terminalDeck.executeQuick(button, event, socialPickerOpen ? 'chat' : openTerminalTile!.id); onCommandExecuted();
                    }}
                    onExecutePair={(button, target, event) => {
                        const pickerKey = terminalGestures.pickerTile && 'suggestedKey' in terminalGestures.pickerTile && typeof terminalGestures.pickerTile.suggestedKey === 'string' ? terminalGestures.pickerTile.suggestedKey : openTerminalTile?.id;
                        terminalDeck.rememberAction(pickerKey, button);
                        terminalGestures.markRightHandFired(); controller.game.triggerHaptic(22); terminalDeck.executePair(button, target, event); onCommandExecuted();
                    }}
                    onStagedExecuted={() => { terminalGestures.markRightHandFired(); onCommandExecuted(); }}
                    haptic={controller.game.triggerHaptic}
                    onClose={() => { setFooterPanel(null); setAbilitiesPickerOpen(false); setSocialPickerOpen(false); terminalGestures.closePicker(); }}
                />}
                </MobileUtilityPopover>
            )}
            <>
            {(isMobile || tree.group !== null) && (lookTargetsOpen && canUseTemporaryTargetMenu && useTerminalDeck
                ? <MobileTerminalLookSheet controller={controller} activeVerbId={activeLookVerb}
                    onExecuted={() => { heldCommandSent.current = true; onCommandExecuted(); }}
                    onClose={() => { heldCommandSent.current = true; setLookTargetsOpen(false); }}/>
                : lookTargetsOpen && canUseTemporaryTargetMenu
                ? <CommandTreeHeldTargets key="look-targets" controller={lookController} tree={tree}
                    button={COMMAND_TREE_LOOK_BUTTON} onCommandExecuted={() => setLookTargetsOpen(false)}/>
                : followTargetsOpen && canUseTemporaryTargetMenu
                ? <CommandTreeHeldTargets key="follow-targets" controller={followController} tree={followTree}
                    button={followButton} onCommandExecuted={() => setFollowTargetsOpen(false)}/>
                : canUseTemporaryTargetMenu && heldDirection && useTerminalDeck
                ? <MobileTerminalDirectionSheet controller={controller} tree={tree} direction={heldDirection}
                    onExecuted={() => { targetFeedback.sent(true); onCommandExecuted(); }}
                    onClose={() => setHeldDirection(null)}/>
                : canUseTemporaryTargetMenu && heldDirection
                ? <CommandTreeHeldDirectionActions controller={controller} tree={tree} direction={heldDirection}
                    onCommandExecuted={() => targetFeedback.sent(true)}/>
                : mobileShopOpen && !useTerminalDeck ? <MobileShopCommandMenu selected={tree.command!} onSelect={tree.chooseCommand}
                    onClose={()=>{tree.clearCommand();controller.shop.closeWorkspace();}}/>
                : isMobile && useTerminalDeck ? <><MobileTerminalDeckGrid
                    tiles={terminalDeck.fixedTiles}
                    deckMode={terminalDeckMode}
                    groupCount={terminalDeck.groupCount}
                      abilitySyncStatus={terminalDeck.abilitySyncStatus}
                    pressingTileId={terminalGestures.pressingTileId} activeSwipe={activeTerminalSwipe} swipeFeedback={terminalGestures.swipeFeedback}
                    bindMode={terminalBindMode} onPickBindTile={(_tile, index) => { setEditingTileIndex(index); setEditingCommandTile(null); }}
                    getSwipeCommand={terminalDeck.getSwipeCommand} getFoodQuickTarget={terminalDeck.getFoodQuickTarget} getValidTargetsForCommand={terminalDeck.getValidTargetsForCommand} handlers={terminalGestures.handlers}/>
                    {!controller.game.viewport?.isLandscape && <div className="mobile-terminal-footer-bar"><PromptCharacterActions controller={controller} /></div>}</>
                : isMobile ? <MobileCommandTiles controller={controller} tree={tree} commandSent={heldCommandSent} heldSocialRelease={heldSocialRelease} onArrangeChange={setMobileArranging} closeRequest={mobileCloseRequest}
                    onTargetCommand={setHeldCommand}/>
                : desktopCategoryId === 'social' ? null
                : <DesktopCommandCategoryCommands categoryId={desktopCategoryId} atShop={atShop} controller={controller} tree={tree} onCommandExecuted={onCommandExecuted} menuHeader={menuHeader}/>)}
            {showTerminalSwipeTargets && activeTerminalSwipe?.command && <MobileTerminalSwipeTargets controller={controller} tile={activeTerminalSwipe.tile} command={activeTerminalSwipe.command}
                getValidTargetsForCommand={terminalDeck.getValidTargetsForCommand}
                haptic={controller.game.triggerHaptic}
                onStagedExecuted={() => { terminalGestures.markRightHandFired(); onCommandExecuted(); }}
                onSelectTarget={(cmd, target, event) => {
                    const swipeKey = 'suggestedKey' in activeTerminalSwipe.tile ? activeTerminalSwipe.tile.suggestedKey : activeTerminalSwipe.tile.id;
                    terminalDeck.rememberAction(swipeKey, cmd);
                    terminalGestures.markRightHandFired();
                    terminalDeck.executePair(cmd, target, event);
                    onCommandExecuted();
                }}/>}
            {!showTerminalSwipeTargets && (useLandscapeTargetLane ? <div className="command-tree-landscape-target-lane">{!mobileArranging && targetBranches}</div> : !mobileArranging && targetBranches)}
            {lookTargetsOpen && canUseTemporaryTargetMenu && useTerminalDeck && (
                <MobileTerminalLookPad activeVerbId={activeLookVerb} />
            )}
            {fleePad.open && canUseTemporaryTargetMenu && useTerminalDeck && <MobileTerminalFleePad active={fleePad.active} />}
            {followTargetsOpen && canUseTemporaryTargetMenu && useTerminalDeck && <MobileTerminalFollowPad active={followVerb} />}
            {showCommandMovement && <div className={`command-tree-branch terminal-inline-popover is-movement-branch is-ability-movement-branch is-ability-side-branch${mapInputEnabled ? ' is-map-control-hidden' : ''}`} aria-label="Movement controls" aria-hidden={mapInputEnabled} inert={mobileArranging || mapInputEnabled}>
                <CommandTreeMovement controller={controller} onCommandExecuted={onCommandExecuted} onDirectionHold={beginDirectionHold}
                    onGridSwipeHold={useTerminalDeck ? beginGridSwipeHold : undefined}
                    onGridSwipeHoldRelease={useTerminalDeck ? endGridSwipeHold : undefined}
                    resolveGridSwipe={useTerminalDeck ? (cell, direction) => getMovementPadSwipeCommand(cell, direction, controller.entries || [], (tree.grouped[1]?.buttons || []).filter(button => tree.sectionFor(button) === 'Doors')) : undefined}
                    onGridSwipe={useTerminalDeck ? (cell, direction) => {
                        const doors = (tree.grouped[1]?.buttons || []).filter(button => tree.sectionFor(button) === 'Doors');
                        const command = getMovementPadSwipeCommand(cell, direction, controller.entries || [], doors);
                        if (!command || controller.game.isSpectateMode || controller.game.gameState !== 'playing') return;
                        if (controller.isHelpMode) controller.executeHelp(command);
                        else executeCommandPanelInput(controller.game, command);
                        onCommandExecuted();
                    } : undefined}
                    onDirectionRelease={endDirectionHold} heldDirection={heldDirection} onFollowClick={followClick}
                    onFollowHold={canUseTemporaryTargetMenu ? beginFollowHold : undefined}
                    onFollowRelease={canUseTemporaryTargetMenu ? endFollowHold : undefined} followTargetsOpen={followTargetsOpen}
                    onLookClick={useTerminalDeck ? lookClick : undefined}
                    onLookHold={useTerminalDeck && canUseTemporaryTargetMenu ? beginLookHold : undefined}
                    onLookRelease={useTerminalDeck && canUseTemporaryTargetMenu ? endLookHold : undefined}
                    lookTargetsOpen={lookTargetsOpen}
                    onFleeHold={useTerminalDeck ? fleePad.begin : undefined}
                    onFleeRelease={useTerminalDeck ? fleePad.end : undefined} fleeTargetsOpen={fleePad.open}/>
            </div>}
            {!mapInputEnabled && !heldCommand && !heldDirection && !showCommandMovement && !activeTerminalSwipe && tree.command && isCommandTreeMoveAction(tree.command) && <div className="command-tree-branch terminal-inline-popover is-movement-branch" role="group" aria-label="Direction pad">
                <CommandTreeMovement controller={controller} onCommandExecuted={onCommandExecuted} onFollowClick={followClick}
                    onFollowHold={canUseTemporaryTargetMenu ? beginFollowHold : undefined}
                    onFollowRelease={canUseTemporaryTargetMenu ? endFollowHold : undefined} followTargetsOpen={followTargetsOpen}/>
            </div>}
            </>
            {mobileReadabilitySplit && isMobile && <div key="movement-map" className={`command-tree-movement-map-slot${mapInputEnabled ? ' is-map-interactive' : ''}`}
                data-map-visible={showMovementMap ? 'true' : 'false'} aria-label="Movement minimap"
                aria-hidden={!showMovementMap || Boolean(openTerminalTile) || showTerminalSwipeTargets}
                inert={mobileArranging || !showMovementMap || Boolean(openTerminalTile) || showTerminalSwipeTargets}/>}
        </div>
    </CommandPanelViews>;
};
