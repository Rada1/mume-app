/** @file DesktopTargetWorkspace.tsx — Compact actions for a selected log target on desktop and mobile. */
import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useUI } from '../../context/GameContext';
import { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useDesktopTargetWorkspace } from '../../hooks/useDesktopTargetWorkspace';
import { useMobileTargetWorkspaceSurface } from '../../hooks/useMobileTargetWorkspaceSurface';
import { useMobileTargetPopoverPosition } from '../../hooks/useMobileTargetPopoverPosition';
import { useDesktopTargetWorkspaceStore } from '../../stores/useDesktopTargetWorkspaceStore';
import { isDesktopTargetWorkspaceRequest } from '../../utils/popoverPanelUtils';
import { MobileQuickTargetPopover } from './MobileQuickTargetPopover';
import { InlineObjectActions } from './InlineObjectActions';
import { getEntityHighlightKind } from '../../utils/inlineCategoryAxes';
import { getInlineGlowColor } from '../../utils/inlineActionModel';
import { getDesktopWorkspaceTarget } from '../../utils/desktopTargetWorkspaceTargets';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useShallow } from 'zustand/react/shallow';
import { useUIStore } from '../../stores/useUIStore';
import type { PopoverState } from '../../types';
import '../HUD/CommandPanelV2.css';
import './DesktopTargetWorkspace.css';
import './MobileTargetPopover.css';

// --- Shared floating menu ---
const DesktopTargetWorkspace = ({request, close}: {request: PopoverState; close: () => void}) => {
 const controller = useCommandTreeController('selected', close, true, {retainPreview: true, followPanelRequests: false});
 const navigation = useDesktopTargetWorkspace(controller, request, close);
 const workspaceRef = useRef<HTMLElement>(null);
 useMobileTargetWorkspaceSurface(workspaceRef, true);
 useMobileTargetPopoverPosition(workspaceRef, true, request, controller.game.viewport?.isMobile === false);
 const selectedObjects = useUIStore(state => state.selectedObjects);
 const selectedTargets = selectedObjects.map(item => {
  const fallback = getDesktopWorkspaceTarget({x:0, y:0, entityId:item.id, category:item.category, context:item.context, keyword:item.keyword, displayName:item.displayName, setId:item.setId || 'selection'}, []);
  if (item.parentNoun) return {...fallback, category:item.category === 'cat-mount-object' ? 'cat-mount-object' : 'cat-container-item', group:item.category === 'cat-mount-object' ? 'objects' : 'inventory', scope:item.category === 'cat-mount-object' ? 'room' : 'self', parentNoun:item.parentNoun};
  const exact = controller.entries.filter(entry => entry.id === item.id && entry.category === item.category);
  if (exact.length === 1) return exact[0];
  const normalize = (value: string) => value.replace(/<[^>]*>/g, '').replace(/^(?:a|an|the)\s+/i, '').replace(/[.!]+$/g, '').trim().toLowerCase();
  const name = normalize(item.displayName || '');
  const matches = name ? controller.entries.filter(entry => entry.category === item.category && ['objects', 'inventory', 'worn'].includes(entry.group) && normalize(entry.gearRow?.name || entry.label) === name) : [];
  return matches.length === 1 ? matches[0] : fallback;
 });
 const target = selectedTargets.length ? selectedTargets[selectedTargets.length - 1] : navigation.initialTarget;
 useEffect(() => { if (target && selectedObjects.length) controller.previewEntity(target); }, [target?.id, target?.category, target?.context, target?.label, controller.previewEntity, selectedObjects.length]);
 const mobileSlot = document.getElementById(controller.game.viewport?.isMobile ? 'mobile-terminal-inline-actions-slot' : 'desktop-terminal-inline-actions-slot');
 const colorSettings = useSettingsStore(useShallow(s => ({
  playerColor: s.playerColor, enemyColor: s.enemyColor, neutralColor: s.neutralColor,
  npcColor: s.npcColor, objectColor: s.objectColor, roomColor: s.roomColor, theme: s.theme,
  useLogColor: s.isRetroMode && s.theme === 'dark' && !s.isClassicMode
 })));
 const entityColor = (colorSettings.useLogColor && request.accentColor) || getInlineGlowColor(target?.category || request.category, controller.game.inlineCategories || [], {
  player: colorSettings.playerColor || undefined, ally: colorSettings.playerColor || undefined,
  enemy: colorSettings.enemyColor || undefined, neutral: colorSettings.neutralColor || undefined,
  npc: colorSettings.npcColor || undefined, object: colorSettings.objectColor || undefined,
  room: colorSettings.roomColor || undefined
 }, colorSettings.theme) || request.accentColor || undefined;
 if (mobileSlot) return createPortal(<div className="mobile-inline-prediction-actions">
  {target && (selectedTargets.length ? <InlineObjectActions controller={controller} targets={selectedTargets} close={close}/> : <MobileQuickTargetPopover entry={target} controller={controller} close={close} persistent showTargetAction={!controller.game.viewport?.isMobile}/>)}
  <button type="button" onClick={close} aria-label="Clear inline actions">×</button>
 </div>, mobileSlot);
 return createPortal(<section ref={workspaceRef} popover="manual"
  className={`desktop-target-workspace is-commands-only command-tree-v2 is-floating is-mobile-target-workspace is-inline-target-popover${controller.game.viewport?.isMobile === false ? ' is-desktop-inline-target' : ''}`} aria-label="Target commands">
  <header className="desktop-target-workspace-header">
   <div className="desktop-target-workspace-name target-highlighter is-target"
    style={entityColor ? ({ '--popover-entity-color': entityColor } as React.CSSProperties) : undefined}
    data-target-kind={getEntityHighlightKind(target?.category || request.category)} data-targetable="true">
    <span>{target?.label || request.context}</span>
   </div>
   <button type="button" aria-label="Close target commands" title="Close (Escape)" onClick={close}>×</button>
  </header>
  {target && (selectedTargets.length ? <InlineObjectActions controller={controller} targets={selectedTargets} close={close}/> : <MobileQuickTargetPopover entry={target} controller={controller} close={close}/>)}
 </section>, document.body);
};

// --- Popover lifetime ---
export const DesktopTargetWorkspaceHost = () => {
 const ui = useUI();
 const request = useDesktopTargetWorkspaceStore(state => state.request);
 const open = useDesktopTargetWorkspaceStore(state => state.open);
 const closeWorkspace = useDesktopTargetWorkspaceStore(state => state.close);
 useEffect(() => {
  if (isDesktopTargetWorkspaceRequest(ui.popoverState)) open(ui.popoverState);
  else { closeWorkspace(); if (!ui.popoverState) useUIStore.getState().clearObjectSelection(); }
 }, [ui.popoverState, open, closeWorkspace]);
 const close = useCallback(() => {
  closeWorkspace();
  useUIStore.getState().clearObjectSelection();
  if (isDesktopTargetWorkspaceRequest(ui.popoverState)) ui.setPopoverState(null);
 }, [closeWorkspace, ui.popoverState, ui.setPopoverState]);
 return request ? <DesktopTargetWorkspace request={request} close={close}/> : null;
};
