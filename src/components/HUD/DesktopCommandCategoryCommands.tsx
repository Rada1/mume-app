/** @file DesktopCommandCategoryCommands.tsx — Flat command list for one desktop family. */
import React from 'react';
import type { useCommandTree } from '../../hooks/useCommandTree';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { commandTreeGroup } from '../../utils/commandTreeGroups';
import { getDesktopCommandCategories,getDesktopCategoryCommands } from '../../utils/desktopCommandCategories';
import { CommandTreeCommandList } from './CommandTreeCommandList';
import { useDesktopCommandDefaults } from '../../hooks/useDesktopCommandDefaults';
import { useMobileCommandTiles } from '../../hooks/useMobileCommandTiles';
import { DesktopCommandPin } from './DesktopCommandPin';
import { DesktopCommandSwipeGrid, type DesktopGridSlot } from './DesktopCommandSwipeGrid';
import { DesktopCommandTargetPin } from './DesktopCommandTargetPin';
import { useDesktopCommandDefaultsStore } from '../../stores/useDesktopCommandDefaultsStore';
import { resolveDesktopRememberedTarget } from '../../hooks/desktopRememberedTarget';
import { getOnlineCommunicationTargets } from '../../utils/commandCommunication';
import { groupCommandsByIntent } from '../../utils/swipeCommandColors';
import { DesktopCommandCategoryIcon } from './DesktopCommandCategoryIcon';
import './CommandIntentHeader.css';

// --- Active category commands ---
export const DesktopCommandCategoryCommands = ({categoryId,atShop,controller,tree,onCommandExecuted,menuHeader}: {
 categoryId:string|null;atShop:boolean;controller:ReturnType<typeof useCommandTreeController>;
 tree:ReturnType<typeof useCommandTree>;onCommandExecuted:()=>void;menuHeader?:React.ReactNode;
}) => {
 const category=getDesktopCommandCategories(atShop).find(entry=>entry.id===categoryId);
 const buttons=React.useMemo(()=>category?getDesktopCategoryCommands(category,tree.grouped):[],[category,tree.grouped]);
 const intentGroups=React.useMemo(()=>category&&category.id!=='social'?groupCommandsByIntent(buttons,button=>button):[],[category,buttons]);
 const defaults=useDesktopCommandDefaults(controller.game.characterName);
 const model=useMobileCommandTiles(controller,tree);
 const tile=category ? model.tiles.find(entry=>entry.id===category.id) : undefined;
 const [arranging, setArranging] = React.useState(false);
 React.useEffect(() => { setArranging(false); }, [categoryId]);
 const savedTargets=useDesktopCommandDefaultsStore(state=>state.targets?.[controller.game.characterName?.toLowerCase() || 'guest']);
 const selected=category ? defaults.resolve(category.id,buttons,tile?.button.command) : undefined;
 const chooseGroupForCommand=React.useCallback((button:Parameters<typeof commandTreeGroup>[0])=>{
  const group=commandTreeGroup(button);
  if(group!==null&&tree.group!==group)tree.chooseGroup(group);
 },[tree.group,tree.chooseGroup]);
 if(!category)return null;
 const usesSwipeGrid = Boolean(tile && category.id !== 'social' && category.id !== 'shop');
 const handleAssignSlot = (button: typeof buttons[number], slot: DesktopGridSlot | null) => {
  if (!tile) return;
  tree.cancelPreview();
  if (slot === 'center') {
   defaults.setDefault(category.id, button);
   model.assignCommand(tile.id, button, 'center');
  } else if (slot === null) {
   model.assignCommand(tile.id, button, 'extra');
  } else {
   model.assignCommand(tile.id, button, slot);
  }
 };
 const renderRow = category.id==='shop' ? undefined : (button:typeof buttons[number],row:React.ReactNode)=>{
  const saved = [button.command, `${button.command}::source`, `${button.command}::destination`].flatMap(key => savedTargets?.[key] ? [{key, entry:savedTargets[key]}] : []);
  const live = saved.length && tree.command?.id === button.id ? [...(tree.targetsFor(button) || []), ...controller.entries, ...getOnlineCommunicationTargets(controller.game.whoList || [])] : [];
  return <React.Fragment key={button.id}><DesktopCommandPin label={button.label.replace(/%n/g,'').trim()}
   selected={selected?.command===button.command}
   onSelect={()=>{tree.cancelPreview();defaults.setDefault(category.id,button);}}>{row}</DesktopCommandPin>
   {tree.command?.id === button.id && saved.filter(item => !resolveDesktopRememberedTarget(item.entry, live)).map(item => <DesktopCommandTargetPin key={item.key} characterName={controller.game.characterName} command={item.key} entry={item.entry}>
    <span className="desktop-command-missing-target">Unavailable: {item.entry.label}</span>
   </DesktopCommandTargetPin>)}</React.Fragment>;
 };
 return <section key={category.id} className={`command-tree-branch terminal-inline-popover command-tree-main-branch desktop-command-category-branch${usesSwipeGrid ? ' is-swipe-grid' : ''}`} aria-label={`${category.label} commands`}>
  <header className="desktop-command-category-header">
   <DesktopCommandCategoryIcon categoryId={category.id}/>
   <span className="desktop-command-category-header-title">{category.label}</span>
   {usesSwipeGrid && buttons.length > 0 && (
    <button type="button" className="desktop-command-arrange-toggle" aria-pressed={arranging}
     onClick={() => setArranging(prev => !prev)}>
     {arranging ? 'Done' : 'Arrange'}
    </button>
   )}
  </header>
  {menuHeader}
  {usesSwipeGrid ? (
   buttons.length > 0 ? (
    <DesktopCommandSwipeGrid
     buttons={buttons}
     centerCommand={selected?.command || tile?.button.command}
     swipeCommands={tile?.button.swipeCommands}
     arranging={arranging}
     tree={tree}
     controller={controller}
     onCommandExecuted={onCommandExecuted}
     beforeChooseCommand={chooseGroupForCommand}
     onAssignSlot={handleAssignSlot}
    />
   ) : <p className="command-tree-section-empty">No commands available.</p>
  ) : (
   <div className="desktop-command-category-list" role="group" aria-label={`${category.label} commands`}>
    {intentGroups.length > 0 ? intentGroups.map(group => <div key={group.id} className="command-intent-group">
     <div className="command-intent-group-header" data-combat-ready={Boolean(controller.game.inCombat && group.id === 'offense') || undefined} style={{'--intent-color': group.color} as React.CSSProperties}>
      <span className="command-intent-group-dot" aria-hidden="true"/><span>{group.label}</span>
     </div>
     <CommandTreeCommandList buttons={group.items} tree={tree} controller={controller} onCommandExecuted={onCommandExecuted} beforeChooseCommand={chooseGroupForCommand} renderCommandRow={renderRow}/>
    </div>) : <CommandTreeCommandList buttons={buttons} tree={tree} controller={controller} onCommandExecuted={onCommandExecuted} beforeChooseCommand={chooseGroupForCommand} renderCommandRow={renderRow}/>}
    {!buttons.length&&<p className="command-tree-section-empty">No commands available.</p>}
   </div>
  )}
 </section>;
};
