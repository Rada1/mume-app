/** @file MobileMountCargo.tsx - Choose mount cargo and its destination. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useCommandMountContents } from '../../hooks/useCommandMountContents';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import { useSecondaryTerminalFilterTouch } from '../../hooks/useSecondaryTerminalFilterTouch';
import './MobileMountCargo.css';

// --- Cargo selection ---
export const MobileMountCargo = ({controller, mount, onBack}: {controller:ReturnType<typeof useCommandTreeController>; mount:CommandActionTargetEntry; onBack:()=>void}) => {
 const cargo = useCommandMountContents(mount);
 const actions = useMountCargoActions({executeCommand:controller.game.executeCommand, inventoryLines:controller.ui.displayInventoryLines || []});
 const secondaryTouch = useSecondaryTerminalFilterTouch();
 const [selected,setSelected] = useState<string[]>([]);
 const [destination,setDestination] = useState<'inventory'|'ground'>('inventory');
 const didOpen = useRef(false);
 useEffect(() => { if (!didOpen.current) { didOpen.current=true; cargo.toggle(); } }, []);
 useEffect(() => { if (actions.status === 'Cargo unloaded.' && !actions.isBusy) {setSelected([]); cargo.refresh();} }, [actions.status, actions.isBusy]);
 const all = cargo.targets.length > 0 && cargo.targets.every(item => selected.includes(item.id));
 const items = useMemo(() => cargo.targets.filter(item => selected.includes(item.id)), [cargo.targets,selected]);
 const run = () => {
  if (!items.length || actions.isBusy) return;
  const chosen = all ? ['all'] : [...items].sort((a,b) => Number(b.context.match(/^(\d+)\./)?.[1] || 1) - Number(a.context.match(/^(\d+)\./)?.[1] || 1)).map(item => item.context);
  void actions.unloadCargo(mount.context, chosen, destination === 'inventory');
 };
 return <section className="mobile-mount-cargo" aria-label="Mount cargo" {...secondaryTouch}>
  {cargo.targets.length > 0 && <div className="mobile-mount-cargo-top"><button type="button" disabled={actions.isBusy} onClick={() => setSelected(all ? [] : cargo.targets.map(item => item.id))}>{all ? 'Deselect all' : 'Select all'}</button></div>}
  <div className="mobile-mount-cargo-items">{cargo.loading ? <span className="mobile-mount-cargo-empty">Checking cargo…</span> : cargo.targets.length ? cargo.targets.map(item => <button type="button" key={item.id} aria-pressed={selected.includes(item.id)} disabled={actions.isBusy} onClick={() => setSelected(prev => prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev,item.id])}>{item.label}</button>) : <span className="mobile-mount-cargo-empty">Nothing carried.</span>}</div>
  {actions.status && <div className="mobile-mount-cargo-status" role="status">{actions.status}</div>}
  <div className="mobile-mount-cargo-footer"><button type="button" disabled={actions.isBusy} aria-pressed={destination === 'ground'} onClick={() => setDestination('ground')}>Ground</button><button type="button" disabled={actions.isBusy} aria-pressed={destination === 'inventory'} onClick={() => setDestination('inventory')}>You</button><button type="button" className="mobile-mount-cargo-run" disabled={!items.length || actions.isBusy} onClick={run}>{destination === 'inventory' ? 'Get' : 'Drop'} ({selected.length})</button></div>
 </section>;
};
