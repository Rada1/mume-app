/** @file DesktopCommandCategoryNav.tsx — One-level desktop command family navigation. */
import { useSettingsStore } from '../../stores/useSettingsStore';
import { AsciiFrame } from '../AsciiFrame';
import React from 'react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useMobileCommandTiles } from '../../hooks/useMobileCommandTiles';
import { MOBILE_TILE_DIRECTIONS } from '../../utils/mobileCommandTiles';
import { SWIPE_ARROW, useDesktopCommandSwipes } from '../../hooks/useDesktopCommandSwipes';
import { getCommandColorIntentLabel, getCommandTextColor, isOffensiveCombatCommand } from '../../utils/swipeCommandColors';
import { MobileCommandLabel } from './MobileCommandLabel';
import { DesktopCommandCategoryIcon } from './DesktopCommandCategoryIcon';
import type { DesktopCommandCategory } from '../../utils/desktopCommandCategories';
import { getDesktopCategoryCommands } from '../../utils/desktopCommandCategories';
import { DESKTOP_SOCIAL_COMMANDS } from '../../utils/desktopSocialCommands';
import { useDesktopCommandDefaults } from '../../hooks/useDesktopCommandDefaults';
import { useDesktopCommandDefaultsStore } from '../../stores/useDesktopCommandDefaultsStore';
import { executeDesktopRememberedTarget, resolveDesktopRememberedTarget } from '../../hooks/desktopRememberedTarget';
import { getOnlineCommunicationTargets } from '../../utils/commandCommunication';
import { isCommandTreeTransfer } from '../../utils/commandTreeTransfer';
import { useTutorialHintCommand } from '../../hooks/useTutorialHintCommand';
import { getTutorialCommandFamily, matchesTutorialCommand } from '../../utils/tutorialHintCommands';
import { getCommandTreeBasePreview } from '../../utils/commandTreePreview';

// --- Category navigation ---
const CLASS_CATEGORY_IDS = new Set(['combat', 'thief', 'mage', 'cleric', 'ranger']);

export const DesktopCommandCategoryNav = ({categories,selectedId,onSelect,onPointerEnter,onPointerLeave,controller,tree}: {
 categories:DesktopCommandCategory[];selectedId:string|null;onSelect:(category:DesktopCommandCategory,button:HTMLButtonElement)=>void;
 onPointerEnter:()=>void;onPointerLeave:(pointerType:string)=>void;
 controller:ReturnType<typeof useCommandTreeController>;tree:ReturnType<typeof useCommandTree>;
}) => {
 const retro = useSettingsStore(state => state.isRetroMode);
 const model=useMobileCommandTiles(controller,tree);
 const swipes=useDesktopCommandSwipes({
  onExecute:(button,event)=>model.execute(button,event),
  onPreview:preview=>controller.game.setCommandPreview?.(preview)
 });
 const tutorialCommand=useTutorialHintCommand();
 const tutorialFamily=getTutorialCommandFamily(tutorialCommand);
 const defaults=useDesktopCommandDefaults(controller.game.characterName);
 const savedTargets=useDesktopCommandDefaultsStore(state => state.targets?.[controller.game.characterName?.toLowerCase() || 'guest']);
 const extraCommands=React.useMemo(()=>new Map(categories.flatMap(category=>{
  const saved=defaults.saved?.[category.id];
  const family=model.tiles.find(tile=>tile.id===category.id);
  return category.id!=='social' && saved && !family?.commands.some(button=>button.command===saved)
   ? [[category.id,getDesktopCategoryCommands(category,tree.grouped)] as const] : [];
 })),[categories,defaults.saved,model.tiles,tree.grouped]);
 return <nav className="command-tree-root-actions command-tree-desktop-category-actions" aria-label="Command categories"
  onPointerEnter={onPointerEnter} onPointerLeave={event=>onPointerLeave(event.pointerType)}>
  {categories.map(category=>{
   const tile=model.tiles.find(entry=>entry.id===category.id);
   const familyCommands=category.id==='social' ? DESKTOP_SOCIAL_COMMANDS : tile?.commands || [];
   const commands=extraCommands.get(category.id) || familyCommands;
   const action=defaults.resolve(category.id,commands,tile?.button.command)
    || tile?.commands.find(button=>button.command===tile.button.command);
   const activeSwipe=swipes.activeSwipe?.categoryId===category.id ? swipes.activeSwipe : null;
   const displayAction=activeSwipe?.button || action;
   const actionLabel=activeSwipe
    ? `${SWIPE_ARROW[activeSwipe.direction]} ${activeSwipe.button.label.replace(/%n/g,'').trim()}`
    : (action?.label.replace(/%n/g,'').trim() || 'Browse');
   const usesTarget=Boolean(displayAction&&model.usesTargetChip(displayAction));
   const remembered=action && savedTargets?.[action.command];
   const transferSource=action && isCommandTreeTransfer(action) ? savedTargets?.[`${action.command}::source`] : undefined;
   const transferDestination=action && isCommandTreeTransfer(action) ? savedTargets?.[`${action.command}::destination`] : undefined;
   const actionColor=displayAction?getCommandTextColor(displayAction.command,displayAction.setId):undefined;
   const combatReady=Boolean(controller.game.inCombat && action && isOffensiveCombatCommand(action.command, action.setId));
   const isTutorialFamily=!controller.isHelpMode && tutorialFamily===category.id;
   const intentLabel=getCommandColorIntentLabel(actionColor);
   const buttonTitle=intentLabel ? `${category.label}: ${actionLabel} (${intentLabel})` : `${category.label}: ${actionLabel}`;
   const boundDirs=tile?.button.swipeCommands
    ? MOBILE_TILE_DIRECTIONS.filter(dir => Boolean(tile.button.swipeCommands?.[dir]))
    : [];
   return <button key={category.id} type="button" className="command-tree-row" title={buttonTitle}
    style={actionColor ? ({'--command-action-color':actionColor} as React.CSSProperties) : undefined}
    data-category-id={category.id} data-category-tier={CLASS_CATEGORY_IDS.has(category.id)?'class':'utility'} data-has-action={action?'true':'false'} data-combat-ready={combatReady || undefined}
    data-swiping={activeSwipe ? 'true' : undefined}
    data-tutorial-highlight={isTutorialFamily && (selectedId!==category.id || matchesTutorialCommand(action && getCommandTreeBasePreview(action.command),tutorialCommand)) || undefined}
    aria-label={action ? `${category.label}: ${actionLabel}. Click to execute, drag to swipe, hover or right-click to browse commands.` : `${category.label}: browse commands.`}
    aria-pressed={selectedId===category.id}
    {...swipes.getHandlers(category.id, tile?.button.swipeCommands, commands)}
    onPointerEnter={event=>{if(event.pointerType==='mouse' && !swipes.activeSwipe)onSelect(category,event.currentTarget);}}
    onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))onSelect(category,event.currentTarget);}}
    onContextMenu={event=>{event.preventDefault();onSelect(category,event.currentTarget);}}
    onKeyDown={event=>{if(event.key===' '){event.preventDefault();onSelect(category,event.currentTarget);}}}
    onClick={event=>{
     if (swipes.consumeSuppressedClick()) return;
     if (!action) { onSelect(category,event.currentTarget); return; }
     if ((transferSource || transferDestination) && !controller.isHelpMode && controller.game.gameState === 'playing' && !controller.game.isSpectateMode) {
      const source = transferSource && resolveDesktopRememberedTarget(transferSource, controller.entries);
      const destination = transferDestination && resolveDesktopRememberedTarget(transferDestination, controller.entries);
      if (source && destination && source.id !== destination.id) {
       controller.game.handleButtonClick({...action, actionType:'command', command:`${action.command.trim().split(/\s+/)[0]} ${source.context} ${destination.context}`}, event);
      } else onSelect(category,event.currentTarget);
      return;
     }
     if (remembered && !controller.isHelpMode && controller.game.gameState === 'playing' && !controller.game.isSpectateMode) {
      const live = [...(tree.targetsFor(action) || []), ...controller.entries, ...getOnlineCommunicationTargets(controller.game.whoList || [])];
      const entry = resolveDesktopRememberedTarget(remembered, live);
      if (entry) executeDesktopRememberedTarget(controller, action, entry, event);
      else onSelect(category,event.currentTarget);
      return;
     }
     model.execute(action,event);
    }}>
    <span className="desktop-command-icon-wrap">
     {activeSwipe && (
      <span className="desktop-swipe-callout is-dragging" style={actionColor ? { color: actionColor } : undefined} aria-hidden="true">
       {SWIPE_ARROW[activeSwipe.direction]} {activeSwipe.button.label.replace(/%n/g,'').trim()}
      </span>
     )}
     <DesktopCommandCategoryIcon categoryId={category.id}/>
     {boundDirs.map(dir => <span key={dir} className={`desktop-swipe-dot${activeSwipe?.direction === dir ? ' is-active' : ''}`} data-dir={dir} aria-hidden="true"/>)}
    </span>
    <span className="desktop-command-category-text">
     <span className="desktop-command-category-name">{category.label}</span>
     <strong className="desktop-command-category-action" style={{color:actionColor}}>
      <MobileCommandLabel label={actionLabel} usesTargetChip={usesTarget}/>
     </strong>
    </span>
   </button>;
  })}
  {retro && <AsciiFrame title="COMMANDS" />}
 </nav>;
};
