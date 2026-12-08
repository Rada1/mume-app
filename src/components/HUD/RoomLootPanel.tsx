/** @file RoomLootPanel.tsx — A direct Get list for room objects and corpse contents. */
import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { DrawerLine } from '../../types';
import type { GroundLootCandidate } from '../../hooks/useRoomLootCandidates';
import type { CommandTargetSuggestion } from '../../objects/targetSuggestionTypes';
import { useRoomLootPanel, type RoomLootSource } from '../../hooks/useRoomLootPanel';
import { useSettingsStore } from '../../stores/useSettingsStore';

// --- Render Section ---
export const RoomLootPanel: React.FC<{
 isMobile: boolean; embedded?: boolean; status?: string; roomCorpses: RoomLootSource[]; groundLootItems: GroundLootCandidate[];
 cargoBusy: boolean; corpseContents: Record<string, DrawerLine[]>;
 examineCorpse: (corpse: RoomLootSource) => void; lootCorpse: (corpse: RoomLootSource) => void;
 lootAllValuables: () => void;
 giveLootToMount: boolean; setGiveLootToMount: (enabled: boolean) => void;
 recipientTarget: string; setRecipientTarget: (target: string) => void; mounts: CommandTargetSuggestion[];
 transferLootToMount: (items: Array<{target: string; label: string}>, mount: string, corpse?: RoomLootSource) => void;
 executeCorpseCommand: (corpse: RoomLootSource, command: string) => void;
 executeCommand: (command: string) => void; onClose: () => void;
}> = ({isMobile, embedded = false, status, roomCorpses, groundLootItems, cargoBusy, corpseContents, examineCorpse, lootCorpse, lootAllValuables, executeCorpseCommand, executeCommand, onClose, giveLootToMount, setGiveLootToMount, recipientTarget, setRecipientTarget, mounts, transferLootToMount}) => {
 const isRetro = useSettingsStore(s => s.isRetroMode && s.theme === 'dark' && !s.isClassicMode);
 const menu = useRoomLootPanel(roomCorpses, corpseContents, examineCorpse);
 const wasBusy = React.useRef(cargoBusy);
 React.useEffect(() => {
  if (wasBusy.current && !cargoBusy && menu.corpse && !corpseContents[menu.corpse.containerId]) examineCorpse(menu.corpse);
  wasBusy.current = cargoBusy;
 }, [cargoBusy, corpseContents, examineCorpse, menu.corpse]);
 if (isRetro || embedded) {
  const getAll = () => {
   if (menu.corpse) { if (giveLootToMount) transferLootToMount(menu.items, recipientTarget, menu.corpse); else lootCorpse(menu.corpse); }
   else if (giveLootToMount) transferLootToMount(groundLootItems.map(item => ({target:item.commandTarget,label:item.label})), recipientTarget);
   else executeCommand('get all');
  };
  const allDisabled = cargoBusy || (menu.corpse ? (giveLootToMount && menu.loading) : (giveLootToMount && !groundLootItems.length));
  return <section className={`room-loot-panel room-loot-simple retro-loot-panel${embedded ? ' is-scavenge-embedded' : ''}`} role={embedded ? "region" : "dialog"} aria-modal={!embedded && isMobile || undefined} aria-label="Get items">
   <header className="room-loot-panel-header">
    {menu.corpse ? <div className="retro-loot-corpse-head"><button className="retro-loot-back" type="button" onClick={menu.back} aria-label="Back to ground items">&lt; back</button><span className="retro-loot-corpse-name">{menu.corpse.label}</span></div>
     : <strong>{embedded ? 'Loot corpses' : 'Loot'}</strong>}
    <button type="button" className="retro-loot-close" onClick={onClose} aria-label="Close loot list">×</button>
   </header>
   <div className="retro-loot-dest" role="group" aria-label="Loot destination">
    <span>To:</span>
    <button type="button" className={!giveLootToMount ? 'is-active' : ''} aria-pressed={!giveLootToMount} disabled={cargoBusy} onClick={() => setGiveLootToMount(false)}>You</button>
    <button type="button" className={giveLootToMount ? 'is-active' : ''} aria-pressed={giveLootToMount} disabled={cargoBusy} onClick={() => setGiveLootToMount(true)}>Mount</button>
    {giveLootToMount && mounts.length > 0 && <select className="retro-loot-mount-select" aria-label="Mount recipient" value={recipientTarget} disabled={cargoBusy} onChange={event => setRecipientTarget(event.target.value)}>
     <option value="mount">My mount</option>{mounts.map(mount => <option key={mount.key} value={mount.value}>{mount.label}</option>)}
    </select>}
   </div>
   <div className="room-loot-list">
    {menu.corpse ? (menu.loading ? <p className="room-loot-simple-empty">Examining…</p>
     : menu.items.length ? menu.items.map(item => <button className="room-loot-simple-row" type="button" key={item.id} disabled={cargoBusy}
      onClick={() => { if (!menu.corpse) return; if (giveLootToMount) transferLootToMount([item], recipientTarget, menu.corpse);
       else executeCorpseCommand(menu.corpse, `get ${item.target} ${menu.corpse.commandTarget}`); }}><span className="retro-loot-item-label">{item.label}</span></button>)
     : <p className="room-loot-simple-empty">Nothing inside.</p>)
    : <>
     {roomCorpses.map(corpse => <button className="room-loot-simple-row is-corpse" type="button" key={corpse.id} disabled={cargoBusy}
      onClick={() => menu.open(corpse)}><span className="retro-loot-item-label">{corpse.label}</span><span className="retro-loot-corpse-arrow" aria-hidden="true">[▸]</span></button>)}
     {groundLootItems.map(item => <button className="room-loot-simple-row" type="button" key={item.id} disabled={cargoBusy}
      onClick={() => giveLootToMount ? transferLootToMount([{target:item.commandTarget,label:item.label}], recipientTarget) : executeCommand(`get ${item.commandTarget}`)}><span className="retro-loot-item-label">{item.label}</span></button>)}
    </>}
   </div>
   {embedded && status && <div className="scavenge-loot-status" role="status">{status}</div>}
   <footer className="retro-loot-footer">
    {(!embedded || menu.corpse) && <button type="button" className="retro-loot-act is-all" disabled={allDisabled} onClick={getAll}>Get All</button>}
    {!menu.corpse && roomCorpses.length > 0 && <button type="button" className="retro-loot-act is-val" disabled={cargoBusy} onClick={lootAllValuables}>Valuables</button>}
   </footer>
  </section>;
 }
 return <section className="room-loot-panel room-loot-simple" role={embedded ? "region" : "dialog"} aria-modal={!embedded && isMobile || undefined} aria-label="Get items">
  <header className="room-loot-panel-header">
   {menu.corpse ? <button className="room-loot-back" type="button" onClick={menu.back} aria-label="Back to ground items"><ChevronLeft size={16}/><span>{menu.corpse.label}</span></button>
    : <strong>Get</strong>}
   <button type="button" onClick={onClose} aria-label="Close loot list"><X size={17}/></button>
  </header>
  <div className="room-loot-transfer-mode">
   <button type="button" role="switch" aria-checked={giveLootToMount} className={`room-loot-mount-toggle${giveLootToMount ? ' is-enabled' : ''}`}
    disabled={cargoBusy} onClick={() => setGiveLootToMount(!giveLootToMount)}>
    <span className="room-loot-toggle-track" aria-hidden="true"><span /></span><span>Loot to mount</span>
   </button>
   {giveLootToMount && mounts.length > 0 && <select aria-label="Mount recipient" value={recipientTarget} disabled={cargoBusy} onChange={event => setRecipientTarget(event.target.value)}>
    <option value="mount">My mount</option>{mounts.map(mount => <option key={mount.key} value={mount.value}>{mount.label}</option>)}
   </select>}
  </div>
  <div className="room-loot-list">
   {menu.corpse ? <>
    <button className="room-loot-simple-row is-all" type="button" disabled={cargoBusy || (giveLootToMount && menu.loading)} onClick={() => {
     if (!menu.corpse) return;
     if (giveLootToMount) transferLootToMount(menu.items, recipientTarget, menu.corpse); else lootCorpse(menu.corpse);
    }}>All</button>
    {menu.loading ? <p className="room-loot-simple-empty">Examining…</p> : menu.items.length ? menu.items.map(item =>
     <button className="room-loot-simple-row" type="button" key={item.id} disabled={cargoBusy}
      onClick={() => { if (!menu.corpse) return; if (giveLootToMount) transferLootToMount([item], recipientTarget, menu.corpse);
       else executeCorpseCommand(menu.corpse, `get ${item.target} ${menu.corpse.commandTarget}`); }}>{item.label}</button>)
     : <p className="room-loot-simple-empty">Nothing inside.</p>}
   </> : <>
    <button className="room-loot-simple-row is-all" type="button" disabled={cargoBusy || (giveLootToMount && !groundLootItems.length)} onClick={() => {
     if (giveLootToMount) transferLootToMount(groundLootItems.map(item => ({target:item.commandTarget,label:item.label})), recipientTarget);
     else executeCommand('get all');
    }}>All</button>
    {roomCorpses.length > 0 && <button className="room-loot-simple-row" type="button" disabled={cargoBusy} onClick={lootAllValuables}>Valuables</button>}
    {roomCorpses.map(corpse => <button className="room-loot-simple-row" type="button" key={corpse.id} disabled={cargoBusy}
     onClick={() => menu.open(corpse)}><span>{corpse.label}</span><ChevronRight size={15} aria-hidden="true"/></button>)}
    {groundLootItems.map(item => <button className="room-loot-simple-row" type="button" key={item.id} disabled={cargoBusy}
     onClick={() => giveLootToMount ? transferLootToMount([{target:item.commandTarget,label:item.label}], recipientTarget) : executeCommand(`get ${item.commandTarget}`)}>{item.label}</button>)}
   </>}
  </div>
 </section>;
};
