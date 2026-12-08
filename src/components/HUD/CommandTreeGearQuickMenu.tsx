/** @file CommandTreeGearQuickMenu.tsx — Quick room, inventory, and equipment cascades. */
import React from 'react';
import { useCommandGearQuickMenu } from '../../hooks/useCommandGearQuickMenu';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { useCommandTree } from '../../hooks/useCommandTree';
import { GearItemLabel } from '../GearItemLabel';
import { CommandTreeGearActions } from './CommandTreeGearActions';
import { ChevronRight } from 'lucide-react';
import { CommandTreeGearContents } from './CommandTreeGearContents';
import { getInventoryItemType, WORN_EQUIPMENT_SLOTS } from '../../utils/gearPanelUtils';
import { useUpwardCommandBranches } from '../../hooks/useUpwardCommandBranches';
import { CommandTreeCollapsibleSection } from './CommandTreeCollapsibleSection';
import { getEntityHighlightKind } from '../../utils/inlineCategoryAxes';
import { useCommandGearTransfer } from '../../hooks/useCommandGearTransfer';
import { CommandTreeGearTransferTargets } from './CommandTreeGearTransferTargets';
import { CommandTreeGearLocationSection } from './CommandTreeGearLocationSection';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { useSettingsStore } from '../../stores/useSettingsStore';

// --- Gear Menu Section ---
export const CommandTreeGearQuickMenu = ({kind, controller, tree, mobileReadabilitySplit = false, style, workspace = false, commandsOnly = false, initialTarget, onSelect, pinControl, docked = false, rememberedTargetId}: {
 kind: 'Inventory'|'Equipment'|'Room';
 controller: ReturnType<typeof useCommandTreeController>;
 tree: Pick<ReturnType<typeof useCommandTree>, 'defer' | 'cancelPreview'>;
 mobileReadabilitySplit?: boolean;
 style?: React.CSSProperties;
 workspace?: boolean;
 commandsOnly?: boolean;
 initialTarget?: CommandActionTargetEntry;
 onSelect?: (entry: CommandActionTargetEntry) => void;
 pinControl?: React.ReactNode;
 docked?: boolean;
 rememberedTargetId?: string;
}) => {
 const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
 const menu = useCommandGearQuickMenu(controller, kind, initialTarget, workspace || docked, onSelect, rememberedTargetId);
 const {items, getFrom, selectedContent, chooseObject, roomEntities, roomObjects, containerFor, toggleContainer} = menu;
 const transfer = useCommandGearTransfer(controller, kind, items.selected, Boolean(selectedContent), workspace);
 const menuRef = React.useRef<HTMLDivElement>(null);
 useUpwardCommandBranches(menuRef, !mobileReadabilitySplit && !workspace && !docked, 'gear');
 const section = items.objectSections.find(entry=>entry.label===kind);
 const useDesktopGearPopover = isRetro && docked && !controller.game.viewport?.isMobile && (kind === 'Equipment' || kind === 'Inventory');
 const useRetroInline = isRetro && docked && !useDesktopGearPopover;
 const openGearPopover = (entry: CommandActionTargetEntry, event: React.MouseEvent<HTMLButtonElement>) => {
  event.stopPropagation();
  const rect = event.currentTarget.getBoundingClientRect();
  const current = controller.ui.popoverState;
  if (current?.entityId === entry.id && current.setId === entry.category) {
   controller.ui.setPopoverState(null);
   return;
  }
  controller.ui.setPopoverState({
   x: rect.left + rect.width / 2,
   y: rect.bottom,
   sourceHeight: rect.height,
   sourceRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
   setId: entry.category,
   category: entry.category,
   context: entry.context,
   entityId: entry.id,
   displayName: entry.label,
   accentColor: controller.targetSelection.colorFor(entry.category),
   menuDisplay: 'list',
  });
 };
 const transferTargets = <CommandTreeGearTransferTargets transfer={transfer}/>;
 const inlineAccordion = <div className="retro-inline-accordion" onClick={event => event.stopPropagation()}>
  <span className="retro-accordion-branch" aria-hidden="true">└─</span>
  <div className="retro-accordion-body">
   <CommandTreeGearActions menu={menu} controller={controller} transfer={transfer} workspace={workspace}/>
   {transferTargets}
  </div>
 </div>;
 const contents = <CommandTreeGearContents menu={menu} tree={tree} workspace={workspace} reset={transfer.reset}
  renderInlineActions={useRetroInline ? (itemId => selectedContent?.id === itemId ? inlineAccordion : null) : undefined}/>;
 const renderEntry = (entry: typeof items.objects[number], slotLabel?: string) => {
  const container = workspace || docked ? containerFor(entry) : undefined;
  const showItemType = docked && kind === 'Inventory' && Boolean(entry.gearRow);
  const itemType = showItemType && entry.gearRow ? getInventoryItemType(entry.gearRow) : undefined;
 const expanded = Boolean(container && getFrom.selected?.key===container.key);
 const isSelectedEntry = items.selected?.id===entry.id&&(!workspace||!selectedContent);
 const contentsId = `quick-contents-${encodeURIComponent(entry.id)}`;
 const button = <button type="button" key={entry.id} className={`command-tree-object${workspace?' desktop-workspace-target':''}`} title={entry.label} aria-expanded={isSelectedEntry}
  data-target-kind={getEntityHighlightKind(entry.category)} data-targetable="true" data-target-id={entry.id}
  style={workspace?{color:controller.targetSelection.colorFor(entry.category)}:undefined}
  onPointerEnter={event=>{if(!workspace&&!docked&&event.pointerType==='mouse')tree.defer(()=>{transfer.reset();chooseObject(entry);});}} onFocus={event=>{if(!docked&&event.currentTarget.matches(':focus-visible')){tree.cancelPreview();transfer.reset();chooseObject(entry);}}} onClick={event=>{tree.cancelPreview();transfer.reset();if(useDesktopGearPopover){openGearPopover(entry,event);return;}chooseObject(entry);}}>
  <span className={showItemType ? 'obsidian-inventory-item-label' : kind==='Equipment'&&entry.gearRow ? 'command-tree-gear-object-label' : undefined}>
   {showItemType && <span className="obsidian-inventory-item-type" aria-hidden={!itemType}>{itemType}</span>}
   {entry.gearRow?<GearItemLabel row={slotLabel?{...entry.gearRow,slotLabel}:entry.gearRow} category={entry.category} showSlot={kind==='Equipment'&&(!items.selected||!controller.game.viewport?.isMobile)}/>:entry.id==='command-panel-self'?'Self':entry.label}
  </span>{!workspace&&<span className="command-tree-row-chevron" aria-hidden="true">‹</span>}
 </button>;
 const rowActions = useRetroInline && isSelectedEntry && !selectedContent ? inlineAccordion : null;
 return container ? <div className="desktop-target-container" key={entry.id}>
  <div className="desktop-target-container-row">
   {button}
   <button type="button" className={useRetroInline ? 'retro-gear-container-open' : 'desktop-target-container-toggle'} aria-expanded={expanded} aria-controls={contentsId}
    aria-label={`${expanded?'Hide':'Show'} contents of ${entry.label}`}
    onClick={event=>{event.stopPropagation();tree.cancelPreview();transfer.reset();toggleContainer(entry);}}>
    {useRetroInline ? '▸' : <ChevronRight size={14} aria-hidden="true"/>}
   </button>
  </div>
  {rowActions}
  {expanded && !useRetroInline && <div id={contentsId} className="desktop-target-container-contents">{contents}</div>}
 </div> : <React.Fragment key={entry.id}>{button}{rowActions}</React.Fragment>;
 };
 const openContainerEntry = useRetroInline && getFrom.selected
  ? (section?.objects.find(entry => containerFor(entry)?.key === getFrom.selected?.key) || items.selected)
  : null;
 const floatingActions = !workspace && !docked && !commandsOnly && controller.game.viewport?.isMobile === false;
 const actionTarget = selectedContent || items.selected;
 const details = !useRetroInline && !useDesktopGearPopover && (!docked || actionTarget) && <div className="command-tree-gear-quick-details">
   {docked && actionTarget && <div className="obsidian-gear-action-heading"><strong>Item actions</strong><span>{actionTarget.label}</span></div>}
   <CommandTreeGearActions menu={menu} controller={controller} transfer={transfer} workspace={workspace}/>
   {docked && transferTargets}
  </div>;
 return <div ref={menuRef} className={`command-tree-gear-quick-menu${workspace?' desktop-target-columns':''}${floatingActions?' has-floating-gear-actions':''}${docked?' obsidian-dock-gear':''}`} style={style} aria-label={`${kind} contents`}>
  {!docked && details}
  {!workspace&&!docked&&getFrom.selected&&items.selected&&(controller.game.viewport?.isMobile
   ? <CommandTreeCollapsibleSection className="command-tree-gear-quick-contents" label={`Contents of ${items.selected.label}`}>{contents}</CommandTreeCollapsibleSection>
   : <section className="command-tree-gear-quick-contents" aria-label={`Contents of ${items.selected.label}`}>{contents}</section>)}
  {!commandsOnly&&<CommandTreeGearLocationSection workspace={workspace} collapsible={kind==='Room'} className={`command-tree-gear-quick-list${kind==='Equipment'?' is-equipment':''}`} label={kind}>
   {pinControl}
   {!section?.ready&&<p className="command-tree-section-empty">Loading {kind.toLowerCase()}…</p>}
   {openContainerEntry ? <div className="retro-gear-container-view">
    <div className="retro-gear-container-bar">
     <button type="button" className="retro-gear-back" onClick={() => { tree.cancelPreview(); transfer.reset(); toggleContainer(openContainerEntry); }}>&lt; back</button>
     <span className="retro-gear-container-name">{openContainerEntry.label}</span>
    </div>
    {contents}
   </div> : <>
   {isRetro && docked && section?.ready && (kind === 'Equipment' || kind === 'Inventory') && <div className="retro-gear-ledger-head" aria-hidden="true">
    <span className="retro-gear-col-slot">{kind === 'Equipment' ? 'SLOT' : 'TYPE'}</span>
    <span className="retro-gear-col-item">ITEM</span>
    <span className="retro-gear-col-cond">COND</span>
   </div>}
   {section?.ready&&kind==='Equipment'&&<>
    {section.objects.filter(entry=>entry.id===`command-tree-${kind.toLowerCase()}-all`).map(entry=>renderEntry(entry))}
    {WORN_EQUIPMENT_SLOTS.map(slot=>{
     const slotEntries=section.objects.filter(entry=>slot.prefixes.some(prefix=>prefix===entry.gearRow?.slot.trim().toLowerCase()));
     return slotEntries.length?slotEntries.map(entry=>renderEntry(entry,slot.label)):<div key={`empty-${slot.key}`} className="command-tree-gear-empty-slot"><span>{slot.label}</span><span>{isRetro ? '—' : 'Nothing'}</span></div>;
    })}
    {section.objects.filter(entry=>entry.id!==`command-tree-${kind.toLowerCase()}-all`&&!WORN_EQUIPMENT_SLOTS.some(slot=>slot.prefixes.some(prefix=>prefix===entry.gearRow?.slot.trim().toLowerCase()))).map(entry=>renderEntry(entry))}
   </>}
   {section?.ready&&kind==='Inventory'&&section.objects.map(entry=>renderEntry(entry))}
   {section?.ready&&kind==='Inventory'&&!section.objects.length&&<p className="command-tree-section-empty">Nothing in your inventory.</p>}
   </>}
   {section?.ready&&kind==='Room'&&<>
    {(!workspace || roomEntities.length > 0) && <CommandTreeCollapsibleSection label="Characters">
     {roomEntities.map(entry=>renderEntry(entry))}
     {!roomEntities.length&&<p className="command-tree-section-empty">No room entities.</p>}
    </CommandTreeCollapsibleSection>}
    {(!workspace || roomObjects.length > 0) && <CommandTreeCollapsibleSection label="Objects">
     {roomObjects.map(entry=>renderEntry(entry))}
     {!roomObjects.length&&<p className="command-tree-section-empty">No room objects.</p>}
    </CommandTreeCollapsibleSection>}
   </>}
  </CommandTreeGearLocationSection>}
  {docked && details}
  {!docked && transferTargets}
 </div>;
};
