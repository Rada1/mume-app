/** @file InlineObjectActions.tsx - Shared gear actions for selected inline objects. */
import React, { useState } from 'react';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { isButtonValidForEntity } from '../../utils/actionUtils';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { getGiveRecipientNames } from '../../utils/groupTargetSuggestions';
import { formatMumeTarget } from '../../utils/keywordUtils';
import { createButton } from '../../utils/buttonFactory';
import { getObjectTraits } from '../../objects/objectTargetModel';
import { isItemContainer } from '../../utils/gameUtils';
import { useUIStore } from '../../stores/useUIStore';
import { recordPendingSelectionAction } from '../../hooks/GameParser/selectedObjectMovement';

// --- Selected object actions ---
export const InlineObjectActions = ({controller, targets, close}: {controller: ReturnType<typeof useCommandTreeController>; targets: CommandActionTargetEntry[]; close: () => void}) => {
 const [transfer, setTransfer] = useState<'give' | 'put' | null>(null);
 const {game, vitals} = controller;
 const selectAll = useUIStore(state => state.selectedObjects.length > 0 && state.selectedObjects.every(item => item.selectAll));
 const first = targets[0];
 const deps = {buttons:controller.menuButtons, inlineCategories:game.inlineCategories, entities:game.entities, roomNpcs:game.roomNpcs, characterInfo:vitals.characterInfo, currentTerrain:game.currentTerrain};
 const containerContents = targets.length > 0 && targets.every(entry => entry.category !== 'cat-mount-object' && Boolean(entry.parentNoun));
 const canConsider = !containerContents && targets.every(entry => ['objects','inventory','worn'].includes(entry.group));
 const actionButtons = controller.actionGroups.flatMap(group => [...group.buttons, ...group.inspectionCommands.map(command => createButton({id:`inline-inspect-${command}`, label:command === 'look' ? 'Look' : 'Consider', command:`${command} %n`, setId:'trait-examine', actionType:'command'}))]);
 if (canConsider && !actionButtons.some(button => /^consider\s+%n\s*$/i.test(button.command.trim()))) {
  actionButtons.push(createButton({id:'inline-consider-object', label:'Consider', command:'consider %n', setId:'trait-examine', actionType:'command'}));
 }
 const buttons = actionButtons.filter((button, index, all) =>
  all.findIndex(other => other.command === button.command) === index
  && !/^(?:bless|cast\s+['"]bless['"])(?:\s|$)/i.test(button.command.trim())
  && (!selectAll || !/^(?:consider|con|examine|look)\b/i.test(button.command.trim()))
  && (!containerContents || /^get\s+%n(?:\s|$)/i.test(button.command.trim()))
  && (button.id === 'inline-consider-object' || targets.every(entry => isButtonValidForEntity(button, entry.id, entry.category, deps, undefined, entry.label))));
 const recipients = getGiveRecipientNames(game.roomPlayers || [], game.roomNpcs || [], vitals.groupMembers || [])
  .filter(name => name.toLowerCase() !== (game.characterName || '').toLowerCase());
 const containers = controller.entries.filter(entry => ['inventory','worn'].includes(entry.group)
  && !targets.some(target => target.id === entry.id)
  && (entry.gearRow?.line?.isContainer || isItemContainer(entry.gearRow?.line?.text || entry.label)
   || getObjectTraits(entry.gearRow?.line || entry.label).includes('trait-container')));
 const inventorySelection = targets.every(entry => entry.group === 'inventory' && !entry.parentNoun && entry.category !== 'cat-container-item');
 const shopInventorySelection = Boolean(controller.shop?.atShop) && targets.length > 0
  && targets.every(entry => entry.group === 'inventory' && !entry.parentNoun && entry.category !== 'cat-container-item');
 const run = (template:string, destination?:string) => {
  const actionVerb = template.trim().split(/\s+/)[0]?.toLowerCase() || '';
  const shouldClose = /^(?:give|sell|mend|sacrifice|junk)\b/i.test(actionVerb);
  if (selectAll) {
   const effectiveTemplate = containerContents && /^get\s+%n\s*$/i.test(template) ? 'get %n %p' : template;
   const command = effectiveTemplate.replace(/%n(?:\|[^\s]+)?/g, 'all').replace(/%p/g, targets[0]?.parentNoun || '').trim();
   targets.forEach(entry => recordPendingSelectionAction(entry.id, actionVerb, entry.context));
   executeCommandPanelInput(game, destination ? `${command} ${destination}` : command, false, false, false, false, {shouldFocus:false, fromUi:true});
   setTransfer(null); if (shouldClose) close(); return;
  }
  targets.forEach(entry => {
   recordPendingSelectionAction(entry.id, actionVerb, entry.context);
   const effectiveTemplate = entry.parentNoun && /^get\s+%n\s*$/i.test(template) ? 'get %n %p' : template;
   const command = effectiveTemplate.replace(/%n(?:\|[^\s]+)?/g, entry.context).replace(/%p/g, entry.parentNoun || '').trim();
   executeCommandPanelInput(game, destination ? `${command} ${destination}` : command, false, false, false, false, {shouldFocus:false, fromUi:true});
  });
  setTransfer(null);
  if (shouldClose) close();
 };
 if (!first) return null;
 if (transfer) return <div className="mobile-quick-target-actions" aria-label={transfer === 'give' ? 'Give to' : 'Put in'}>
  <button type="button" onClick={() => setTransfer(null)}>Back</button>
  {(transfer === 'give' ? recipients.map(name => ({label:name, context:formatMumeTarget(name) || name})) : containers.map(entry => ({label:entry.label, context:entry.context}))).map(item =>
   <button type="button" key={item.context} onClick={() => run(`${transfer} %n`, item.context)}>{item.label}</button>)}
 </div>;
 return <div className="mobile-quick-target-actions" aria-label="Object actions">
  {targets.every(entry => entry.category === 'cat-mount-object' && Boolean(entry.parentNoun)) && !buttons.some(button => /^unsaddle\b/i.test(button.command.trim())) && <button type="button" onClick={() => run('unsaddle %p %n')}>Unsaddle</button>}
  {containerContents && !buttons.some(button => /^get\s+%n(?:\s|$)/i.test(button.command.trim())) && <button type="button" onClick={() => run('get %n %p')}>Get</button>}
  {!containerContents && inventorySelection && containers.length > 0 && <button type="button" onClick={() => setTransfer('put')}>Put</button>}
  {shopInventorySelection && (['sell', 'mend', 'value'] as const).map(verb => <button type="button" key={`shop-${verb}`}
   style={{color:getCommandTextColor(verb)}} onClick={() => run(`${verb} %n`)}>{verb[0].toUpperCase() + verb.slice(1)}</button>)}
  {buttons.filter(button => {
   const verb = button.command.trim().toLowerCase().split(/\s+/)[0];
   if (shopInventorySelection && ['sell','mend','value'].includes(verb)) return false;
   if (inventorySelection && containers.length > 0 && verb === 'put') return false;
   return verb === 'give' ? recipients.length > 0 : verb === 'put' ? (inventorySelection && containers.length > 0) : !['select-recipient', 'select-container'].includes(button.actionType || '');
  }).map(button => <button type="button" key={button.id} style={{color:getCommandTextColor(button.command, button.setId)}} onClick={() => {
   const verb = button.command.trim().toLowerCase().split(/\s+/)[0];
   if (verb === 'give' || verb === 'put') setTransfer(verb); else run(button.command);
  }}>{button.label.replace(/%n/g, '').trim()}</button>)}
 </div>;
};
