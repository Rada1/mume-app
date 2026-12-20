/** @file MobileQuickTargetPopover.tsx — Direct actions and inspection for a tapped mobile log target. */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useCorpseContentsStore } from '../../stores/useCorpseContentsStore';
import { useUIStore } from '../../stores/useUIStore';
import { recordPendingSelectionAction } from '../../hooks/GameParser/selectedObjectMovement';
import { getMobileQuickTarget, isStackedItem } from '../../utils/mobileQuickTargetActions';
import { getQuickTargetInspectionRows, getSceneInspection } from '../../hooks/quickTargetInspectionRows';
import { stripAnsiCodes } from '../../utils/ansi';
import { sanitizeMumeHtml } from '../../utils/securityUtils';
import { resolveActionIcon } from '../../utils/actionIcons';
import { DesktopCommandCategoryIcon } from '../HUD/DesktopCommandCategoryIcon';
import { getCommandTextColor } from '../../utils/swipeCommandColors';
import { getCommunicationCommands } from '../../utils/commandCommunication';
import { getChatChannelColor } from '../../utils/chatWindowUtils';
import { MumeTwoInspection } from './MumeTwoInspection';
import { ItemConditionText } from '../Messages/ItemConditionText';
import { usePinnedGearReportStore } from '../../stores/usePinnedGearReportStore';
import { useMapper } from '../../context/MapperContext';
import { findRoomShopkeeper } from '../../utils/shopkeeperUtils';
import { getShopRoomLabel } from '../../utils/shopRoomUtils';
import { getDesktopWorkspaceTarget } from '../../utils/desktopTargetWorkspaceTargets';
import { canSetTargetChipFromCategory } from '../../utils/inlineCategoryAxes';
import { isGroupMemberOccupant } from '../../utils/groupTargetSuggestions';

const resolvePopoverCategoryId = (command: string, label: string): string | null => {
 const verb = command.trim().split(/\s+/)[0]?.toLowerCase() || label.trim().toLowerCase();
 if (['examine', 'look', 'consider', 'scout', 'track', 'search'].includes(verb)) return 'observe';
 if (['whois', 'info', 'stat'].includes(verb)) return 'information';
 if (['hit', 'kill', 'bash', 'kick', 'assist', 'rescue', 'disengage', 'backstab', 'charge'].includes(verb)) return 'combat';
 if (['eat', 'drink', 'sip', 'quaff', 'taste', 'pour', 'butcher', 'drain'].includes(verb)) return 'consume';
 if (['get', 'loot', 'take', 'drop', 'wear', 'remove', 'wield', 'hold', 'put', 'give', 'fill', 'empty'].includes(verb)) return 'gear';
 if (['ride', 'lead', 'dismount', 'saddle', 'unsaddle', 'abandon'].includes(verb)) return 'mounts';
 if (['chat', 'say', 'tell', 'whisper', 'ask', 'social'].includes(verb)) return 'social';
 if (['open', 'close', 'lock', 'unlock', 'pick', 'light', 'snuff', 'camp', 'follow', 'group'].includes(verb)) return 'interact';
 return null;
};

// --- Inspection and actions ---
export const MobileQuickTargetPopover = ({ entry, controller, close, inline = false, embedded = false, persistent = false, selectedTargets, showTargetAction = true, externalInspection = false }: {
 entry: CommandActionTargetEntry; controller: Pick<ReturnType<typeof useCommandTreeController>, 'game' | 'vitals'>;
 close: () => void; inline?: boolean; embedded?: boolean; persistent?: boolean; selectedTargets?: CommandActionTargetEntry[]; showTargetAction?: boolean; externalInspection?: boolean;
}) => {
 const { game, vitals } = controller;
 const selectedObjects = useUIStore(state => state.selectedObjects);
 const mapper = useMapper();
 const shopRoomId = String(mapper.currentRoomId || '').replace(/^m_/, '');
 const atShop = Boolean(findRoomShopkeeper(game.roomNpcs, game.entities || {}) || getShopRoomLabel(mapper.currentRoomId, mapper.rooms, mapper.preloadedCoordsRef.current?.[shopRoomId]));
 const gearReport = usePinnedGearReportStore(state => state.report);
 const gearAction = Boolean(!inline && game.viewport?.isMobile && gearReport && (entry.group === 'inventory' || entry.group === 'worn'));
 const allContainerContents = useCorpseContentsStore(state => state.contents);
 const hasMultiple = useMemo(() => {
  const base = (entry.context || entry.keyword || '').trim().replace(/^\d+\./, '').toLowerCase();
  if (!base || base === 'all') return false;
  const containerLines = entry.parentId ? allContainerContents[entry.parentId]
   : (entry.category === 'cat-container-item' || entry.parentNoun) ? Object.values(allContainerContents).find(list => list.some(item => item.id === entry.id || item.stableId === entry.id || item.entityId === entry.id || (item.isItem && item.text.toLowerCase().includes(entry.label.toLowerCase())))) : undefined;
  const source = containerLines || (entry.group === 'worn' ? game.displayEqLines : entry.group === 'inventory' ? game.displayInventoryLines : []);
  if (!source?.length) return false;
  let count = 0;
  for (const line of source) {
   if (!line.isItem) continue;
   const matchesRow = line.id === entry.id || line.stableId === entry.id || line.entityId === entry.id
    || (entry.label && line.text.toLowerCase().includes(entry.label.toLowerCase()));
   if (matchesRow && isStackedItem(line.text)) return true;
   const ctx = (line.context || '').trim().replace(/^\d+\./, '').toLowerCase();
   if (ctx === base || line.text.toLowerCase().includes(base)) count++;
   if (count > 1) return true;
  }
  return false;
 }, [entry.context, entry.keyword, entry.label, entry.group, entry.parentId, entry.parentNoun, entry.category, entry.id, allContainerContents, game.displayEqLines, game.displayInventoryLines]);
 const model = useMemo(() => getMobileQuickTarget(entry, game.inlineCategories || [], vitals.characterInfo, hasMultiple),
  [entry, game.inlineCategories, vitals.characterInfo, hasMultiple]);
 const batchModels = selectedObjects.length > 1 && (model.kind === 'object' || model.kind === 'corpse')
  ? (selectedTargets || selectedObjects.map(item => getDesktopWorkspaceTarget({x:0, y:0, entityId:item.id, category:item.category, context:item.context, keyword:item.keyword, displayName:item.displayName, setId:item.setId || 'selection'}, []))).map(item => getMobileQuickTarget(item, game.inlineCategories || [], vitals.characterInfo)) : [];
 const containerId = `quick-target:${game.roomNum}:${entry.id}:${inline ? 'scene' : model.target}`;
 const lines = useCorpseContentsStore(state => state.contents[containerId]);
 const [inspectionTarget, setInspectionTarget] = useState('');
 const [considerTarget, setConsiderTarget] = useState('');
 const [whoisTarget, setWhoisTarget] = useState('');
 const [chatOpen, setChatOpen] = useState(false);
 const isContainerItem = entry.category === 'cat-container-item' || Boolean(entry.parentNoun);
 const isAllTarget = model.target.trim().toLowerCase() === 'all';
 const isAlly = entry.category === 'cat-ally' || entry.category === 'cat-ally-remote' || Boolean(entry.groupMember);
 const isGroupmate = Boolean(entry.groupMember) || isGroupMemberOccupant({ id: entry.id.replace(/^roomchars:/, ''), name: entry.context, short: entry.label, keyword: entry.keyword }, vitals.groupMembers || []);
 const isLocal = entry.scope !== 'remote' && entry.category !== 'cat-ally-remote';
 const chatCommands = isAlly ? getCommunicationCommands(model.target, isLocal, false) : [];
 const popoverState = useUIStore(state => state.popoverState);
 const typedCommand = inline && externalInspection && popoverState?.sceneTypedId && popoverState.entityId === entry.id
  ? popoverState.sceneInspectionCommand : undefined;
 const considering = typedCommand ? /^con/i.test(typedCommand) : considerTarget === containerId;
 const inspecting = typedCommand ? /^(?:ex|l)/i.test(typedCommand) : inspectionTarget === containerId;
 const identifying = whoisTarget === containerId;
 const actionsRef = useRef<HTMLDivElement>(null);
 const actionTopRef = useRef<number | null>(null);
 // Keep the action row in place as the inspection area grows above it.
 useLayoutEffect(() => {
  const actions = actionsRef.current;
  const panel = actions?.closest<HTMLElement>('.is-inline-target-popover');
  if (inline || (!inspecting && !considering && !identifying) || !actions || !panel || actionTopRef.current === null) return;
  const top = parseFloat(panel.style.getPropertyValue('--target-popover-top'));
  if (!Number.isFinite(top)) return;
  const delta = actionTopRef.current - actions.getBoundingClientRect().top;
  panel.style.setProperty('--target-popover-top', `${Math.max(8, Math.min(top + delta, window.innerHeight - panel.offsetHeight - 8))}px`);
 }, [inline, inspecting, lines, considering, identifying, popoverState?.capturedConsiderLines, popoverState?.capturedWhoisLines]);
 const startInlineCapture = (command: string, kind: 'examine' | 'consider' | 'whois') => {
  useUIStore.getState().setPopoverState(current => current?.sceneInlineTarget && current.entityId === entry.id ? {
   ...current, sceneTypedId: undefined, sceneInspectionCommand: command, isCapturingExamine: kind === 'examine',
   isCapturingConsider: kind === 'consider', isCapturingWhois: kind === 'whois',
   capturedExamineLines: undefined, capturedConsiderLines: undefined, capturedWhoisLines: undefined,
   whoisTarget: kind === 'whois' ? model.target : undefined,
  } : current);
 };
 const runGearAction = (command: string) => {
  const verb = command.trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (verb) recordPendingSelectionAction(entry.id, verb, entry.context);
  executeCommandPanelInput(game, command, false, false, false, false, {shouldFocus:false, fromUi:true});
  if (/^give\b/i.test(command.trim())) { useUIStore.getState().clearObjectSelection(); close(); return; }
  if (!persistent && /^(?:give|sell|mend|eat|drink|sip|quaff|consume|sacrifice|junk)\b/i.test(command.trim())) close();
 };
 const examine = () => {
  if (!model.target || game.isSpectateMode) return;
  if (gearAction || (model.kind === 'object' && !inline)) { runGearAction(`examine ${model.target}`); return; }
  if (!inline && !gearAction) {
   executeCommandPanelInput(game, `examine ${model.target}`, false, false, false, false, {shouldFocus:false, fromUi:true});
   if (!persistent) close(); return;
  }
  actionTopRef.current = actionsRef.current?.getBoundingClientRect().top ?? null;
  setWhoisTarget(''); setConsiderTarget('');
  setInspectionTarget(containerId);
  const command = `examine ${model.target}`;
  if (externalInspection) game.parser.finalizeCapture();
  if (inline && !embedded) startInlineCapture(command, 'examine');
  useCorpseContentsStore.getState().requestContents(containerId, model.target);
  game.parser.setPendingFlags(true, true, command);
  game.executeCommand(command, true, true, false, true, {shouldFocus:false, fromUi:true});
 };
 const consider = () => {
  if (!model.target || game.isSpectateMode) return;
  if (gearAction || model.kind === 'object') { runGearAction(`consider ${model.target}`); return; }
  if (!inline && !gearAction) {
   executeCommandPanelInput(game, `consider ${model.target}`, false, false, false, false, {shouldFocus:false, fromUi:true});
   if (!persistent) close(); return;
  }
  const current = useUIStore.getState().popoverState;
  if (!current) return;
  actionTopRef.current = actionsRef.current?.getBoundingClientRect().top ?? null;
  setWhoisTarget(''); setInspectionTarget('');
  setConsiderTarget(containerId);
  const command = `consider ${model.target}`;
  if (inline) startInlineCapture(command, 'consider');
  else useUIStore.getState().setPopoverState({...current, isCapturingConsider:true, capturedConsiderLines:undefined,
   isCapturingCommandReport:false, capturedCommandReportLines:undefined});
  game.parser.setPendingFlags(true, true, command);
  game.executeCommand(command, true, true, false, true, {shouldFocus:false, fromUi:true});
 };
 const whois = () => {
  const current = useUIStore.getState().popoverState;
  if (!model.target || !current || game.isSpectateMode) return;
  if (!inline) {
   setWhoisTarget('');
   useUIStore.getState().setPopoverState({ ...current, hasInspectionCard:false, isCapturingWhois:false,
    capturedWhoisLines:undefined, whoisTarget:undefined });
   executeCommandPanelInput(game, `whois ${model.target}`, false, false, false, false, {shouldFocus:false, fromUi:true});
   return;
  }
  actionTopRef.current = actionsRef.current?.getBoundingClientRect().top ?? null;
  setInspectionTarget(''); setConsiderTarget(''); setWhoisTarget(containerId);
  const command = `whois ${model.target}`;
  startInlineCapture(command, 'whois');
  executeCommandPanelInput(game, command, true, true, false, false, {shouldFocus:false, fromUi:true});
 };
 const examineLines = lines ?? (inline && !embedded && popoverState?.capturedExamineLines ? [] : undefined);
 const inspection = getQuickTargetInspectionRows(examineLines || [], model.kind === 'corpse');
 const structured = inline && inspecting && model.kind !== 'corpse' && inspection.length
  ? getSceneInspection(inspection) : undefined;
 const displayName = structured?.name || entry.label;
 const distinctName = displayName.toLowerCase().replace(/^(?:an?|the) /, '') !==
  entry.label.toLowerCase().replace(/^(?:an?|the) /, '');
 const pending = inline && Boolean(popoverState?.isCapturingExamine || popoverState?.isCapturingConsider || popoverState?.isCapturingWhois);
 const details = <>
  {identifying && <div className="mobile-quick-target-details" aria-live="polite">{popoverState?.isCapturingWhois ? 'Looking up player…' :
   popoverState?.capturedWhoisLines?.length ? popoverState.capturedWhoisLines.map((line, index) => <div key={`${index}:${line}`} dangerouslySetInnerHTML={{__html:sanitizeMumeHtml(line)}} />) : 'No Whois information returned.'}</div>}
  {considering && <div className="mobile-quick-target-details">{popoverState?.isCapturingConsider ? 'Considering…' :
   popoverState?.capturedConsiderLines?.length ? popoverState.capturedConsiderLines.map((line, index) => <div key={`${index}:${line}`}>{stripAnsiCodes(line).replace(/<[^>]*>/g, '').trim()}</div>) : 'No assessment returned.'}</div>}
  {inspecting && examineLines === undefined && <div className="mobile-quick-target-details">Examining…</div>}
  {model.kind === 'corpse' && inspecting && examineLines !== undefined && <div className="mobile-quick-target-details">
   <span className="mobile-quick-target-caption">Contents</span>
   {inspection.length ? inspection.map((line, index) => <div key={`${index}:${line.text}`}>{line.text}</div>) : <div>Nothing inside.</div>}
  </div>}
  {model.kind !== 'corpse' && inspecting && examineLines !== undefined && <div className="mobile-quick-target-details">
   {structured ? <MumeTwoInspection result={structured} /> : inspection.length ? inspection.map((line, index) => (
    <div key={`${index}:${line.text}`} className={line.heading ? 'mobile-quick-target-equipment-heading' : line.slot ? 'mobile-quick-target-equipment-item' : undefined}>
     {line.slot ? <>
      <span className="mobile-quick-target-equipment-slot">{`<${line.slot}>`}</span>
      <span className="mobile-quick-target-equipment-name"><ItemConditionText content={line.text} /></span>
     </> : line.text}
    </div>
   )) : 'No description available.'}
  </div>}
 </>;
 return <div className="mobile-quick-target">
  {inline && <header className="mume-two-target-header">
   <div className="mume-two-target-identity">
    <strong>{displayName}</strong>
    {distinctName && <small>{entry.label}</small>}
   </div>
   {structured?.condition && <span className="mume-two-examine-condition">{structured.condition}</span>}
   <button type="button" onClick={close}>{embedded ? 'Clear selection' : 'Dismiss'}</button>
  </header>}
  {!inline && details}
  <div ref={actionsRef} className="mobile-quick-target-actions">
   {showTargetAction && model.target && canSetTargetChipFromCategory(entry.category) && !game.isSpectateMode && <button type="button" data-action="target" onClick={() => vitals.setTarget(model.target)}>Target</button>}
   {!batchModels.length && !isContainerItem && !isAllTarget && model.target && entry.category !== 'cat-room' && model.kind !== 'exit' && entry.scope !== 'remote' && entry.category !== 'cat-ally-remote' && !game.isSpectateMode && <button type="button" disabled={pending} data-action="examine" aria-pressed={inline ? inspecting : undefined} style={{ color: getCommandTextColor('examine') }} onClick={examine}><DesktopCommandCategoryIcon categoryId="observe" />Examine</button>}
   {!isContainerItem && !isAllTarget && gearAction && model.target && !game.isSpectateMode && !model.actions.some(action => action.label === 'Consider') && <button type="button" data-action="consider" aria-pressed={inline ? considering : undefined} style={{ color: getCommandTextColor('consider') }} onClick={consider}><DesktopCommandCategoryIcon categoryId="observe" />Consider</button>}
   {model.target && isAlly && !isGroupmate && !game.isSpectateMode && <button type="button" data-action={isLocal ? 'chat' : 'tell'} style={{ color: getCommandTextColor('social', 'trait-social') }} aria-expanded={isLocal ? chatOpen : undefined} onClick={() => {
    if (isLocal) { setChatOpen(open => !open); return; }
    const tell = chatCommands.find(choice => choice.command === 'tell');
    if (!tell) return;
    game.setParley(current => ({ ...current, active:true, mode:'parley', command:tell.command, target:tell.target }));
    close();
    if (game.viewport?.isMobile) document.getElementById('mud-input')?.focus();
    else requestAnimationFrame(() => document.getElementById('mud-input')?.focus());
   }}><DesktopCommandCategoryIcon categoryId="social" />{isLocal ? 'Chat' : 'Tell'}</button>}
   {model.actions.filter(action => !batchModels.length || batchModels.every(item => item.actions.some(candidate => candidate.label === action.label))).map(action => {
    const categoryId = resolvePopoverCategoryId(action.command, action.label);
    const actionColor = getCommandTextColor(action.command);
    const runCommand = (cmd: string) => {
     if (batchModels.length) {
      batchModels.forEach(item => { const command = item.actions.find(candidate => candidate.label === action.label)?.command; if (command) executeCommandPanelInput(game, command, false, false, false, false, {shouldFocus:false, fromUi:true}); });
      if (!persistent) close(); return;
     }
     if (gearAction || model.kind === 'object') { runGearAction(cmd); return; }
     executeCommandPanelInput(game, cmd, false, false, false, false, {shouldFocus:false, fromUi:true});
     if (!persistent) close();
    };
    const mainBtn = <button type="button" disabled={pending} key={action.label} data-action={action.label.toLowerCase().replace(/\s+/g, '-')}
     aria-pressed={inline && action.label === 'Consider' ? considering : undefined} style={{ color: actionColor }} onClick={() => {
      if (!batchModels.length && action.label === 'Consider') { consider(); return; }
      if (!batchModels.length && action.label === 'Whois') { whois(); return; }
      runCommand(action.command);
     }}>{action.label !== 'Go' && <span aria-hidden="true">{categoryId ? <DesktopCommandCategoryIcon categoryId={categoryId} /> : React.createElement(resolveActionIcon(action.command, action.label), { size:15 })}</span>}{action.label}</button>;
    if (!action.allCommand) return mainBtn;
    return <div key={action.label} className="mobile-quick-target-action-pair">
     {mainBtn}
     <button type="button" disabled={pending} className="mobile-quick-target-all-btn" style={{ color: actionColor }}
      onClick={() => runCommand(action.allCommand!)}>all</button>
    </div>;
   })}
   {!model.actions.length && (!model.target || game.isSpectateMode) && <span className="mobile-quick-target-empty">No quick actions available.</span>}
  </div>
  {atShop && entry.group === 'inventory' && !isContainerItem && !isAllTarget && model.target && !game.isSpectateMode && <section className="mobile-quick-shop-actions" aria-label="Shop actions">
   <div className="mobile-quick-target-actions">{(['sell', 'value', 'mend'] as const).map(verb => <button key={verb} type="button" style={{ color: getCommandTextColor(verb) }} onClick={() => runGearAction(`${verb} ${model.target}`)}>{verb[0].toUpperCase() + verb.slice(1)}</button>)}</div>
  </section>}
  {chatOpen && !isGroupmate && <div className="mobile-quick-target-actions mobile-quick-target-channels" aria-label="Chat channels">
   {chatCommands.map(choice => <button type="button" key={choice.command} style={{ color:getChatChannelColor(choice.command) }} onClick={() => {
    game.setParley(current => ({ ...current, active:true, mode:'parley', command:choice.command, target:choice.target }));
    close();
    if (!game.viewport?.isMobile) requestAnimationFrame(() => document.getElementById('mud-input')?.focus());
   }}>{choice.label}</button>)}
  </div>}
  {inline && !externalInspection && (inspecting || considering || identifying) && (
   <div className="mume-two-inspection">
     {!inspecting && <div className="mume-two-inspection-caption">{considering ? 'Assessment' : 'Whois'}</div>}
    <div role="status">{details}</div>
   </div>
  )}
 </div>;
};
