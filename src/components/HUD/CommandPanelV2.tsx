/** @file CommandPanelV2.tsx — Minimal command-first branching menu workspace. */
// @refresh reset
import React from 'react';
import { UiProfiler, withUiProfiler } from '../Utility/UiProfiler';
import { uiPerformance } from '../../utils/uiPerformance';
import { createPortal } from 'react-dom';
import { ChevronUp } from 'lucide-react';
import { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandTree } from '../../hooks/useCommandTree';
import type { UnifiedCommandActionScope } from '../../hooks/useUnifiedCommandActions';
import { CommandTreeAction } from './CommandTreeAction';
import { CommandTreeOutputs } from './CommandTreeOutputs';
import { DesktopShopPanel } from './DesktopShopPanel';
import { DesktopGearControls } from './DesktopGearControls';
import { CommandPanelYouSummary } from './CommandPanelYouSummary';
import { CommandTreeMenuHeader } from './CommandTreeMenuHeader';
import { DesktopCommandCategoryNav } from './DesktopCommandCategoryNav';
import { DesktopTerminalDeck } from './DesktopTerminalDeck';
import { DesktopCommandBar } from './DesktopCommandBar';
import { DesktopCommandDrawer } from './DesktopCommandDrawer';
import { DesktopCommandRightNow } from './DesktopCommandRightNow';
import { PromptStatusLines } from './PromptStatusLines';
import type { DesktopCommandGroupId } from '../../utils/desktopCommandGroups';
import { useModeStore } from '../../stores/useModeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useInputStore } from '../../stores/useInputStore';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { useCommandShopStore } from '../../stores/useCommandShopStore';
import { isCommandTreePracticeAction } from '../../utils/commandTreePractice';
import { CommandPanelV2Branches } from './CommandPanelV2Branches';
import { useDesktopCommandCategoryNavigation } from '../../hooks/useDesktopCommandCategoryNavigation';
import './UnifiedCommandPanel.css';
import './CommandPanelV2.css';
import './CommandPanelFlatDock.css';
import './CommandDockStrip.css';
import './CommandDockStripMobile.css';
import './CommandDockMobileFocus.css';
import './CommandDockMobileReadabilityMenus.css';
import './MobileCommandTargets.css';
import './MobileCommandTargetSections.css';
import './DesktopCommandCategories.css';
import './DesktopCommandTargets.css';
import './DesktopControlSystem.css';
import './DesktopDockPanels.css';
import { useDesktopDockPanels } from '../../hooks/useDesktopDockPanels';
import { useDesktopGearPin } from '../../hooks/useDesktopGearPin';
import { useCommandInfoStore } from '../../stores/useCommandInfoStore';
import { useCommandDockPosition } from '../../hooks/useCommandDockPosition';
import { useQuickStateMenuPosition } from '../../hooks/useQuickStateMenuPosition';
import { useQuickStateMenuGesture } from '../../hooks/useQuickStateMenuGesture';
import { useQuickStateHover } from '../../hooks/useQuickStateHover';
import { useUpwardCommandBranches } from '../../hooks/useUpwardCommandBranches';
import { useMobileReadabilityMenuBounds } from '../../hooks/useMobileReadabilityMenuBounds';
import { useMobileCommandTileLayout } from '../../hooks/useMobileCommandTileLayout';
import type { PopoverState } from '../../types';
import { isDesktopTargetWorkspaceRequest } from '../../utils/popoverPanelUtils';
import { useDesktopObsidianDock, useObsidianCharacterDock } from '../../hooks/useObsidianCharacterDock';
import { ObsidianCharacterDock } from './ObsidianCharacterDock';
import { ObsidianQuickSettings } from './ObsidianQuickSettings';
import { getObsidianStateTone } from '../../utils/obsidianStateTone';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { getTutorialCommandFamily } from '../../utils/tutorialHintCommands';
import { useCommandDockSlots } from '../../hooks/useCommandDockSlots';
// --- Render Section ---
const isInlineEntityPopover = (state: PopoverState | null | undefined): boolean => Boolean(
 state?.entityId && !state.commandPanelCapture && !['command-panel-room', 'command-panel-self'].includes(state.entityId)
 && (!state.type || state.type === 'menu') && state.menuDisplay !== 'dial'
);

export const CommandPanelV2 = withUiProfiler('Commands', ({initialScope, onClose}: {initialScope?: UnifiedCommandActionScope; onClose?: () => void}) => {
 const [gearMenu, setGearMenu] = React.useState<'Inventory'|'Equipment'|null>(null);
 const [desktopGroup, setDesktopGroup] = React.useState<DesktopCommandGroupId|null>(null);
 const [showMovePad, setShowMovePad] = React.useState(() => {
  try { return localStorage.getItem('mume-desktop-move-pad-open-v1') !== '0'; } catch { return true; }
 });
 const toggleMovePad = React.useCallback(() => {
  setShowMovePad(prev => {
   const next = !prev;
   try { localStorage.setItem('mume-desktop-move-pad-open-v1', next ? '1' : '0'); } catch { /* ignore */ }
   return next;
  });
 }, []);
 const obsidianDock = useObsidianCharacterDock();
 const [frontCharacterMenu, setFrontCharacterMenu] = React.useState<'character'|'gear'|'group'>('character');
 // V2 builds its own command tree; the legacy action groups are only needed by gear quick menus.
 const controller = useCommandTreeController(initialScope, onClose, gearMenu !== null || obsidianDock.view === 'Equipment' || obsidianDock.view === 'Inventory');
 const finishTree = uiPerformance.startWork('Target tree');
 const tree = useCommandTree(controller);
 finishTree();
 const {game} = controller;
 const tutorialCommand = useTutorialHintCommand();
 const tutorialFamily = getTutorialCommandFamily(tutorialCommand);
 const tutorialStance = tutorialCommand === 'rest' || tutorialCommand === 'stand';
 const activeView = useModeStore(state=>state.activeView);
 const spectateTarget = useModeStore(state=>state.spectateTarget);
 const viewingSpectateTarget = game.isSpectateMode && activeView === 'target';
 const summaryCharacterName = controller.vitals?.characterInfo?.name || game.characterName || '';
 const summaryScopeKey = game.isSpectateMode
  ? `spectate:${viewingSpectateTarget ? spectateTarget || '' : 'self'}`
  : `player:${summaryCharacterName}`;
 const stanceValue = (game.isRiding || ['riding', 'mounted'].includes((game.playerPosition || '').toLowerCase())) ? 'riding' : game.playerPosition;
 const isMobile = game.viewport?.isMobile === true;
 const activeReport = usePinnedGearReportStore(state => state.report);
 const peopleOpen = usePinnedGearReportStore(state => state.peopleOpen);
 const shopOpen = useCommandShopStore(state => state.browsing);
 React.useEffect(() => {
  if (!isMobile && (activeReport || peopleOpen || shopOpen) && isCommandTreePracticeAction(tree.command)) {
   tree.clearCommand();
   controller.practice.setOpen(false);
  }
 }, [isMobile, activeReport, peopleOpen, shopOpen, tree.command, tree.clearCommand, controller.practice.setOpen]);
 React.useEffect(() => {
  if (isMobile && tutorialCommand && useCommandInfoStore.getState().collapsed === false) useCommandInfoStore.getState().collapse();
 }, [isMobile, tutorialCommand]);
 const isObsidianTheme = useSettingsStore(state => state.isObsidianMode && state.theme !== 'light');
 const useCombinedRetroStatus = useSettingsStore(state => state.isRetroMode && state.theme === 'dark' && !state.isClassicMode);
 const useMobileTerminalDeck = useSettingsStore(state => state.isRetroMode && state.retroMobileTerminalDeck && state.theme === 'dark' && !state.isClassicMode);
 const isObsidianMobile = isMobile && isObsidianTheme && !useCombinedRetroStatus;
 const mobileCharacterView = isObsidianMobile ? obsidianDock.view : null;
 const dockPanels = useDesktopDockPanels();
 const gearPin = useDesktopGearPin();
 const quickMenuPlacement = useQuickStateMenuPosition(tree.quick,true);
 const quickHover = useQuickStateHover(tree.quick, () => tree.setQuick(null));
 const mobileCommandFocus = isMobile;
 const atShop = controller.shop.atShop ?? controller.shop.available;
 const menuDismissTimerRef = React.useRef<number|null>(null);
 const menuStateRef = React.useRef({group:tree.group,help:controller.isHelpMode,practice:controller.practice.open});
 menuStateRef.current = {group:tree.group,help:controller.isHelpMode,practice:controller.practice.open};
 const cancelScheduledMenuClose = () => {
  if (menuDismissTimerRef.current !== null) window.clearTimeout(menuDismissTimerRef.current);
  menuDismissTimerRef.current = null;
 };
 const closeSubmenu = () => {
  cancelScheduledMenuClose();
  if (tree.group !== null) tree.chooseGroup(tree.group);
  if (controller.isHelpMode) controller.toggleHelpMode();
 };
 const closeMenuAfterAction = () => {
  // Mobile command tiles stay in place after execution.
 };
 const closeSubmenuRef = React.useRef(closeSubmenu);
 closeSubmenuRef.current = closeSubmenu;
 const dismissMenuOnPointerLeave = (pointerType: string) => {
  if (pointerType === 'touch') return;
  cancelScheduledMenuClose();
  const leavingMenu = menuStateRef.current;
  if (!isMobile && leavingMenu.practice) return;
  if (leavingMenu.group === null && !leavingMenu.help) return;
  menuDismissTimerRef.current = window.setTimeout(() => {
   menuDismissTimerRef.current = null;
   const currentMenu = menuStateRef.current;
   if (!isMobile && currentMenu.practice) return;
   if (currentMenu.group !== leavingMenu.group || currentMenu.help !== leavingMenu.help) return;
   closeSubmenuRef.current();
  }, 220);
 };
 const openCommandGroup = (index:number) => {
  cancelScheduledMenuClose();
  if (gearMenu && !gearPin.pinned) closeGearMenu();
  if (obsidianDock.view === 'Equipment' || obsidianDock.view === 'Inventory') obsidianDock.select(null);
  const replacingInlinePopover = dismissReadabilityInlinePopover();
  if (replacingInlinePopover) {
   tree.setQuick(null);
   closeGearMenu();
  }
  if (tree.group === index) return;
  tree.chooseGroup(index);
 };
 React.useEffect(() => () => {
  if (menuDismissTimerRef.current !== null) window.clearTimeout(menuDismissTimerRef.current);
 }, []);
 const prepareCharacterView = () => {
  useCommandInfoStore.getState().collapse();
  dismissReadabilityInlinePopover();
  if (tree.group !== null || controller.isHelpMode) closeSubmenu();
  tree.setQuick(null);
 };
 const selectMobileCharacterView = (view: typeof obsidianDock.view) => {
  if (view) prepareCharacterView();
  controller.previewEntity(null);
  obsidianDock.select(view);
 };
 const openGearMenu = (label: 'Inventory'|'Equipment') => {
  prepareCharacterView();
  setFrontCharacterMenu('gear');
  setGearMenu(label);
 };
 const closeGearMenu = () => {setGearMenu(null); gearPin.clearPin(); controller.previewEntity(null);};
 const isRotatedLandscape = game.viewport?.isRotatedLandscape === true;
 const landscapeSummaryOverlay = Boolean(isMobile && game.viewport?.isLandscape && !isRotatedLandscape);
 const dockSlots = useCommandDockSlots(isRotatedLandscape);
 const tabbedCharacterDock = (useDesktopObsidianDock(isMobile) || useCombinedRetroStatus) && Boolean(dockSlots);
 React.useEffect(() => { obsidianDock.reset(); tree.setQuick(null); }, [obsidianDock.reset, tree.setQuick, tabbedCharacterDock, isObsidianMobile, summaryScopeKey]);
 const mobileReadabilitySplit = Boolean(isMobile && dockSlots && !isRotatedLandscape);
 useMobileCommandTileLayout(isMobile,dockSlots?.app);
 const readabilityInlinePopoverOpen = mobileReadabilitySplit && !useMobileTerminalDeck && isInlineEntityPopover(controller.ui.popoverState);
 const hideCommandMenuForInlinePopover = readabilityInlinePopoverOpen && !isDesktopTargetWorkspaceRequest(controller.ui.popoverState);
 const dismissReadabilityInlinePopover = () => {
  if (!readabilityInlinePopoverOpen) return false;
  controller.ui.setPopoverState(null);
  return true;
 };
 const {position:dockPopupPosition, anchorRef:dockPopupButtonRef, update:updateDockPopupPosition} = useCommandDockPosition(isMobile, tree.group !== null && !mobileCommandFocus, tree.group);
 const openQuickMenu = (label: string, button: HTMLElement) => {
  quickHover.cancel();
  dismissReadabilityInlinePopover();
  if (!gearPin.pinned) closeGearMenu();
  if (mobileCharacterView) selectMobileCharacterView(null);
  quickMenuPlacement.anchorRef.current = button;
  tree.setQuick(label);
 };
 const quickGesture = useQuickStateMenuGesture(isMobile && !game.isSpectateMode, openQuickMenu,
  () => tree.setQuick(null), game.triggerHaptic);
 useMobileReadabilityMenuBounds(mobileReadabilitySplit || landscapeSummaryOverlay, dockSlots);
 const branchListRef = React.useRef<HTMLDivElement>(null);
 React.useLayoutEffect(() => {
  if (tree.group === null) return;
  const rootBranch = Array.from(branchListRef.current?.querySelectorAll<HTMLElement>('.command-tree-branch') || [])
   .find(branch => branch.getAttribute('aria-label') === tree.grouped[tree.group!]?.label);
  if (rootBranch) rootBranch.scrollTop = 0;
 }, [tree.group]);
 React.useLayoutEffect(() => {
  if (tree.group === null || !tree.command) return;
  const branches = Array.from(branchListRef.current?.querySelectorAll<HTMLElement>('.command-tree-branch') || []);
  const submenu = branches[branches.length - 1];
  if (branches.length > 1 && submenu) submenu.scrollTop = 0;
 }, [tree.group, tree.command?.id, tree.command?.command]);
 useUpwardCommandBranches(branchListRef, Boolean(dockSlots && tree.group !== null && !mobileCommandFocus));
 React.useEffect(() => {
  if (isMobile || typeof window === 'undefined' || window.innerWidth < 641) return;
  const branchList = branchListRef.current;
  if (!branchList) return;
  branchList.scrollTo({left: tree.group === null ? 0 : branchList.scrollWidth, behavior: 'smooth'});
 }, [isMobile, tree.command?.id, tree.group, tree.targets.length]);
 const mobileCategoryMenu = <nav className={isMobile && !dockSlots ? 'command-tree-categories' : 'command-tree-root-actions'} aria-label="Command groups" onPointerEnter={cancelScheduledMenuClose} onPointerLeave={event=>{tree.cancelPreview();if(dockSlots||isMobile)dismissMenuOnPointerLeave(event.pointerType);}}>
  {tree.grouped.map((group,index) => mobileReadabilitySplit && index === 1 ? null : <button key={group.label} className="command-tree-row" aria-expanded={tree.group === index && !readabilityInlinePopoverOpen} ref={tree.group === index ? (el => { if (el) dockPopupButtonRef.current = el; }) : undefined}
   onPointerEnter={event => {if(event.pointerType==='touch')return;dockPopupButtonRef.current=event.currentTarget;if(!mobileCommandFocus)updateDockPopupPosition();openCommandGroup(index);}} onFocus={event => {if(!event.currentTarget.matches(':focus-visible'))return;dockPopupButtonRef.current=event.currentTarget;if(!mobileCommandFocus)updateDockPopupPosition();openCommandGroup(index);}}
   onClick={event => {dockPopupButtonRef.current=event.currentTarget;if(!mobileCommandFocus)updateDockPopupPosition();openCommandGroup(index);}}><span className="command-tree-row-label">{group.label}</span>
   {!isMobile && <span className="command-tree-row-chevron" aria-hidden="true">&#8249;</span>}</button>)}
 </nav>;
 const desktopCategoryNavigation=useDesktopCommandCategoryNavigation(tree,isMobile,atShop,openCommandGroup,button=>{
  cancelScheduledMenuClose();dockPopupButtonRef.current=button;updateDockPopupPosition();
 });
 const desktopCategoryId=desktopCategoryNavigation.selectedId;
 const categoryMenu = isMobile ? mobileCategoryMenu : <DesktopCommandCategoryNav categories={desktopCategoryNavigation.visibleCategories} selectedId={desktopCategoryId}
  onSelect={desktopCategoryNavigation.select} onPointerEnter={cancelScheduledMenuClose}
  onPointerLeave={pointerType=>{tree.cancelPreview();if(dockSlots)dismissMenuOnPointerLeave(pointerType);}} controller={controller} tree={tree}/>;
 const useDesktopBar = !isMobile && Boolean(dockSlots?.bar);
 const useRetroMobileBar = isMobile && useCombinedRetroStatus && !useMobileTerminalDeck && Boolean(dockSlots?.bar);
 const useDesktopContextDeck = useDesktopBar && useCombinedRetroStatus && game.gameState === 'playing';
 const useUnifiedBar = (useDesktopBar && !useDesktopContextDeck) || useRetroMobileBar;
 const commandToolbar = !isMobile && (useDesktopBar
  ? <div id="desktop-commands-panel" className="command-tree-dock-action-bar">
   {!useDesktopContextDeck && <div id="desktop-movement-pad-slot" className="desktop-movement-pad-slot" hidden={!showMovePad} />}
  </div>
  : tabbedCharacterDock
  ? <div id="desktop-commands-panel" className="command-tree-dock-action-bar">
   {categoryMenu}
   <div id="desktop-movement-pad-slot" className="desktop-movement-pad-slot" />
  </div>
  : <><button type="button" className="desktop-dock-toggle" data-tutorial-highlight={!dockPanels.commandsOpen && (Boolean(tutorialFamily) || tutorialCommand === 'flee' || tutorialCommand?.startsWith('follow ') || Boolean(tutorialCommand && /^(?:north|south|east|west|up|down)$/.test(tutorialCommand))) || undefined} aria-expanded={dockPanels.commandsOpen} aria-controls="desktop-commands-panel" onClick={()=>{if(dockPanels.commandsOpen)closeSubmenu();dockPanels.toggle('commands');}}><span>Commands</span><ChevronUp aria-hidden="true" size={14}/></button><div id="desktop-commands-panel" hidden={!dockPanels.commandsOpen} className="command-tree-dock-action-bar">
   {categoryMenu}
   <div id="desktop-movement-pad-slot" className="desktop-movement-pad-slot" />
  </div></>);
 const activeGear = isObsidianMobile
  ? (mobileCharacterView === 'Inventory' || mobileCharacterView === 'Equipment' ? mobileCharacterView : null) : gearMenu;
 const gearControls = (!isMobile || isObsidianMobile) && !tabbedCharacterDock && <DesktopGearControls active={activeGear}
  pin={gearPin} controller={controller} tree={tree} open={isObsidianMobile ? selectMobileCharacterView : openGearMenu}
  close={isObsidianMobile ? () => selectMobileCharacterView(null) : closeGearMenu} compact={isObsidianMobile}/>;
 const combineCharacterStatus = tabbedCharacterDock && useCombinedRetroStatus;
 const retroFooter = combineCharacterStatus ? (dockSlots?.retroFooter ?? null) : null;
 const quickSettings = tabbedCharacterDock ? <ObsidianQuickSettings controller={controller} tree={tree} stance={stanceValue} embedded={combineCharacterStatus}/> : null;
 const characterSummary = <UiProfiler id="Character summary"><CommandPanelYouSummary fallbackName={game.characterName} scoreLines={controller.ui?.scoreLines}
  executeCommand={game.executeCommand} scopeKey={summaryScopeKey} headerActions={gearControls} frontMenu={frontCharacterMenu}
  mobileDock={isObsidianMobile ? { view: mobileCharacterView, select: selectMobileCharacterView } : undefined}
  renderObsidianDock={tabbedCharacterDock ? (details, meta) => <ObsidianCharacterDock dock={obsidianDock} details={details} controller={controller} tree={tree} characterName={meta.name} characterSubtitle={meta.subtitle} characterLevel={meta.level} vitalsSlot={meta.vitalsSlot} modesSlot={combineCharacterStatus ? quickSettings : undefined} retroTrigger={retroFooter ? dockSlots?.retroTrigger : null} onSelect={view => {
   if (tree.group !== null || controller.isHelpMode) closeSubmenu();
   tree.cancelPreview(); controller.previewEntity(null); obsidianDock.select(view);
  }}/>: undefined}
  onActivateCharacter={() => {if (gearMenu) closeGearMenu(); setFrontCharacterMenu('character');}}
  onActivateGroup={() => {if (gearMenu) closeGearMenu(); useCommandInfoStore.getState().collapse(); setFrontCharacterMenu('group');}}/></UiProfiler>;
 const characterSummaryPortal = landscapeSummaryOverlay
  ? <div className="command-tree-v2 landscape-character-summary-overlay">{combineCharacterStatus && useMobileTerminalDeck ? <><div id="landscape-panel-toggles" /><div id="portrait-character-footer">{characterSummary}</div></> : characterSummary}</div>
  : characterSummary;
 const portraitTerminalStatusSlot = isMobile && !game.viewport?.isLandscape && combineCharacterStatus && useMobileTerminalDeck
  ? dockSlots?.actions ?? null
  : null;
 const characterControls = tabbedCharacterDock ? (combineCharacterStatus ? null : quickSettings) : <>{!isMobile && dockSlots && <button type="button" className="desktop-dock-toggle desktop-character-toggle" aria-expanded={dockPanels.characterOpen} aria-controls="desktop-character-controls command-dock-summary" onClick={()=>{if(dockPanels.characterOpen){tree.setQuick(null);closeGearMenu();useCommandInfoStore.getState().collapse();setFrontCharacterMenu('character');}dockPanels.toggle('character');}}><span>Character</span><ChevronUp aria-hidden="true" size={14}/></button>}<div id={!isMobile && dockSlots ? 'desktop-character-controls' : undefined} hidden={!isMobile && !!dockSlots && !dockPanels.characterOpen} className="command-tree-dock-controls-inner">
    <nav className="command-tree-state-controls" aria-label="Quick state controls">
     {[['Position', stanceValue], ['Mood', game.mood], ['Cast Speed', game.spellSpeed], ['Alertness', game.alertness]].map(([label,value]) =>
      <div key={label} className="command-tree-quick-state" onPointerDown={event=>quickGesture.onPointerDown(label,event)} onPointerMove={quickGesture.onPointerMove} onPointerUp={quickGesture.onPointerUp} onPointerCancel={quickGesture.onPointerCancel} onLostPointerCapture={quickGesture.onLostPointerCapture} onPointerEnter={event=>{if(event.pointerType!=='touch'&&!game.isSpectateMode)openQuickMenu(label,event.currentTarget);}} onPointerLeave={event=>{if(tree.quick===label)quickHover.leave(label,event.pointerType);}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null)&&tree.quick===label)tree.setQuick(null);}}>
       <button type="button" disabled={game.isSpectateMode} data-tutorial-highlight={tutorialStance && label === 'Position' && tree.quick !== label || undefined} data-tone={getObsidianStateTone(label, value) || undefined} aria-haspopup="true" aria-expanded={tree.quick === label && !readabilityInlinePopoverOpen} title={`${label}: ${value || '\u2014'}`} onFocus={event=>{if(event.currentTarget.matches(':focus-visible')&&!game.isSpectateMode)openQuickMenu(label,event.currentTarget);}} onClick={event => {if(quickGesture.shouldSuppressClick()){event.preventDefault();event.stopPropagation();return;} game.triggerHaptic(20); tree.quick === label && !readabilityInlinePopoverOpen ? tree.setQuick(null) : openQuickMenu(label,event.currentTarget);}}>{getObsidianStateTone(label, value) && <i className="obsidian-state-dot obsidian-mobile-state-dot" aria-hidden="true" />}<span className="desktop-control-label">{label === 'Cast Speed' ? 'Cast' : label === 'Alertness' ? 'Alert' : label}</span><small>{value || '\u2014'}</small></button>
       {tree.quick===label&&!readabilityInlinePopoverOpen&&<section popover="manual" ref={quickMenuPlacement.menuRef} className="command-tree-quick-options" aria-label={label} style={quickMenuPlacement.position}>{tree.quickButtons.map(button=><div key={button.id} data-quick-state-option={button.id} data-quick-state-hovered={quickGesture.hoveredOptionId===button.id||undefined}><CommandTreeAction controller={controller} button={button} selected={button.id === tree.selectedQuickButtonId}/></div>)}</section>}
       </div>)}
     </nav>
   </div></>;
 const menuHeaderInRootBranch = Boolean(dockSlots && tree.group !== null && (!mobileCommandFocus || mobileReadabilitySplit));
 const commandMenu = <div className={`command-tree-dock-popup${mobileCommandFocus ? ' command-tree-mobile-focus-popup command-tree-v2' : ''}${mobileReadabilitySplit && mobileCommandFocus ? ' command-tree-mobile-readability-popup' : ''}`} role={mobileCommandFocus ? 'dialog' : undefined} inert={mobileCharacterView !== null} aria-modal={mobileCommandFocus || undefined} aria-label={mobileCommandFocus ? 'Command menu' : undefined} style={!mobileCommandFocus && dockPopupPosition ? {
  ...(dockSlots && !isMobile ? {
   left:dockPopupPosition.left ?? 8,
   right:'auto',
   maxWidth:dockPopupPosition.rightMaxWidth ?? dockPopupPosition.maxWidth,
  } : {right:dockPopupPosition.right,maxWidth:dockPopupPosition.maxWidth}),
  bottom:dockPopupPosition.bottom,
  } : undefined} onPointerEnter={cancelScheduledMenuClose} onPointerLeave={event=>dismissMenuOnPointerLeave(event.pointerType)} onClick={event=>{
  if (!isMobile) return;
  if (event.target instanceof Element) {
   if (event.target.closest('[data-command-tree-persistent-shop]')) return;
   const menuItem = event.target.closest('[data-menu-item="true"]');
   if (menuItem && !menuItem.hasAttribute('data-command-tree-selection')) closeMenuAfterAction();
  }
 }}>
  {!menuHeaderInRootBranch && !isMobile && <CommandTreeMenuHeader showSkills={tree.group === 0} cancelPreview={tree.cancelPreview}/>}
  {!isMobile && mobileCommandFocus && !mobileReadabilitySplit && categoryMenu}
  <UiProfiler id="Menu branches"><CommandPanelV2Branches controller={controller} tree={tree} branchListRef={branchListRef} isMobile={isMobile}
   mobileReadabilitySplit={mobileReadabilitySplit} desktopCategoryId={desktopCategoryId} atShop={atShop}
   menuHeader={menuHeaderInRootBranch && !isMobile ? <CommandTreeMenuHeader showSkills={tree.group === 0} cancelPreview={tree.cancelPreview}/> : undefined} onCommandExecuted={closeMenuAfterAction}/></UiProfiler>
 </div>;
 React.useLayoutEffect(() => {
  if (!mobileCommandFocus || mobileReadabilitySplit) return;
  const branchList = branchListRef.current;
  const branches = branchList?.querySelectorAll<HTMLElement>(':scope > .command-tree-branch');
  const activeBranch = branches?.[branches.length - 1];
  if (activeBranch && typeof activeBranch.scrollIntoView === 'function') {
   activeBranch.scrollIntoView({block:'nearest',inline:tree.command ? 'end' : 'start',behavior:'smooth'});
  }
 }, [mobileCommandFocus, mobileReadabilitySplit, tree.command?.id, tree.command?.command, tree.targets.length]);
 if (dockSlots) return <>
  {createPortal(portraitTerminalStatusSlot ? <><div id="portrait-panel-toggles" /><div id="portrait-character-footer">{characterSummaryPortal}</div></> : characterSummaryPortal, landscapeSummaryOverlay ? dockSlots.app : portraitTerminalStatusSlot ?? retroFooter ?? dockSlots.summary)}{createPortal(characterControls, dockSlots.controls)}{createPortal(commandToolbar, dockSlots.actions)}
  {isMobile && !retroFooter && dockSlots.retroFooter && createPortal(<PromptStatusLines controller={controller} tree={tree} stance={stanceValue} />, dockSlots.retroFooter)}
  {useUnifiedBar && !useCombinedRetroStatus && dockSlots.context && createPortal(<DesktopCommandRightNow controller={controller} atShop={atShop} />, dockSlots.context)}
  {useDesktopContextDeck && createPortal(<DesktopTerminalDeck controller={controller} tree={tree} atShop={atShop} showMovePad={showMovePad} onToggleMovePad={toggleMovePad}/>, dockSlots.app)}
  {useUnifiedBar && dockSlots.bar && createPortal(<DesktopCommandBar activeGroup={desktopGroup} onToggleGroup={id => {
   const next = desktopGroup === id ? null : id;
   if (next && useInputStore.getState().input.trim()) useInputStore.getState().setInput('');
   setDesktopGroup(next);
  }} showMovePad={isMobile ? undefined : showMovePad} onToggleMovePad={isMobile ? undefined : toggleMovePad} controller={controller} tree={tree} atShop={atShop} />, dockSlots.bar)}
  {useUnifiedBar && desktopGroup && typeof document !== 'undefined' && createPortal(<DesktopCommandDrawer groupId={desktopGroup} onClose={() => setDesktopGroup(null)} controller={controller} tree={tree} atShop={atShop} />, document.body)}
  {(isMobile || tree.group !== null || controller.isHelpMode) && !hideCommandMenuForInlinePopover && createPortal(commandMenu, mobileCommandFocus ? dockSlots.app : dockSlots.menu)}
  <span className="command-tree-portal-host" aria-hidden="true" /><DesktopShopPanel controller={controller}/><UiProfiler id="Captured output"><CommandTreeOutputs controller={controller}/></UiProfiler>
 </>;
 return <aside className="command-guide-panel unified-command-panel command-tree-v2" aria-label="Command tree">
  {!isMobile && <div className="command-tree-desktop-category-bar">{categoryMenu}</div>}
  {isMobile && !mobileCommandFocus && <div className="command-tree-category-bar">{categoryMenu}</div>}
  <div className="command-tree-flat-layout">
   <section className="command-tree-character-dock" aria-label="Character controls">{characterSummary}{characterControls}</section>
   {!hideCommandMenuForInlinePopover
    ? mobileCommandFocus && typeof document !== 'undefined'
     ? createPortal(commandMenu, document.querySelector<HTMLElement>('.app-container') || document.body)
     : commandMenu
    : null}
  </div>
  <DesktopShopPanel controller={controller}/><UiProfiler id="Captured output"><CommandTreeOutputs controller={controller}/></UiProfiler>
 </aside>;
});
