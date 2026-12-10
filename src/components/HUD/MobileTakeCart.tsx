/** @file MobileTakeCart.tsx - Clean room loot selection for the Take tile. */
import React from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useMobileTakeCart } from '../../hooks/useMobileTakeCart';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import './MobileTakeCart.css';

// --- Selection view ---
export const MobileTakeCart = ({controller, onClose, immediateLoot = false, onItemExecuted, haptic}: {
 controller: ReturnType<typeof useCommandTreeController>;
 onClose: () => void;
 immediateLoot?: boolean;
 onItemExecuted?: () => void;
 haptic?: (duration: number) => void;
}) => {
 const cart = useMobileTakeCart(controller);
 const [destination,setDestination] = React.useState<'inventory'|'mount'>('inventory');
 const secondaryItemAction = React.useRef<string | null>(null);
 const secondaryItemActionTimer = React.useRef<number | null>(null);
 const secondaryPointerCleanup = React.useRef<(() => void) | null>(null);
 const lastHoveredSource = React.useRef<string | null>(null);
 const [firedItemKey,setFiredItemKey] = React.useState<string | null>(null);
 const [removedItems,setRemovedItems] = React.useState<Record<string, true>>({});
 const firedItemTimer = React.useRef<number | null>(null);
 const cargo = useMountCargoActions({executeCommand:controller.game.executeCommand,inventoryLines:controller.ui.displayInventoryLines || []});
 React.useEffect(() => {
  if (!immediateLoot) return;
  const handlePointerMove = (event: PointerEvent) => {
   if (event.pointerType === 'touch' && !event.isPrimary) return;
   if (cargo.isBusy) return;
   const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-terminal-take-source]');
   const key = row?.dataset.terminalTakeSource;
   if (!key) { lastHoveredSource.current = null; return; }
   if (key !== lastHoveredSource.current) haptic?.(10);
   lastHoveredSource.current = key;
   if (key === cart.source) return;
   if (key === 'ground') cart.selectSource(null);
   else {
    const source = cart.sources.find(entry => entry.key === key);
    if (source) cart.selectSource(source);
   }
  };
  window.addEventListener('pointermove', handlePointerMove, {passive:true});
  return () => window.removeEventListener('pointermove', handlePointerMove);
 }, [immediateLoot, cart.source, cart.sources, cart.selectSource, cargo.isBusy, haptic]);
 React.useEffect(() => { if (!cargo.isBusy && /^Gave \d+ items? to the mount\./.test(cargo.status)) cart.clear(); }, [cargo.isBusy, cargo.status]);
 React.useEffect(() => { setRemovedItems({}); }, [controller.game.roomNum]);
 React.useEffect(() => () => {
  secondaryPointerCleanup.current?.();
  if (secondaryItemActionTimer.current !== null) window.clearTimeout(secondaryItemActionTimer.current);
  if (firedItemTimer.current !== null) window.clearTimeout(firedItemTimer.current);
 }, []);
 const getItem = (item: (typeof cart.items)[number], sourceKey = cart.source, sourceValue?: string) => {
  if (cargo.isBusy) return;
  const source = cart.sources.find(entry => entry.key === sourceKey);
  const sourceToken = sourceValue ?? source?.value;
  const command = `get ${item.value}${sourceToken ? ` ${sourceToken}` : ''}`;
  setRemovedItems(previous => ({...previous, [`${sourceKey}\u0000${item.key}`]: true}));
  setFiredItemKey(item.key);
  if (firedItemTimer.current !== null) window.clearTimeout(firedItemTimer.current);
  firedItemTimer.current = window.setTimeout(() => {
   setFiredItemKey(null);
   firedItemTimer.current = null;
  }, 420);
  haptic?.(18);
  if (destination === 'mount') {
   cargo.transferLootToMount([{target:item.value, label:item.label, source:sourceToken}], 'mount');
  } else {
   executeCommandPanelInput(controller.game, command, false, false, false, false, {fromUi:true, shouldFocus:false});
  }
  onItemExecuted?.();
 };
 const visibleItems = immediateLoot
  ? cart.items.filter(item => !removedItems[`${cart.source}\u0000${item.key}`])
  : cart.items;
 const setLootDestination = (next: 'inventory'|'mount') => {
  if (cargo.isBusy) return;
  if (destination === next) return;
  haptic?.(10);
  setDestination(next);
 };
 const handleDestinationPointerDown = (event: React.PointerEvent<HTMLButtonElement>, next: 'inventory'|'mount') => {
  if (!immediateLoot || cargo.isBusy || event.pointerType !== 'touch' || event.isPrimary) return;
  secondaryPointerCleanup.current?.();
  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const actionKey = `destination:${next}`;
  let didMove = false;
  const cleanup = () => {
   window.removeEventListener('pointermove', onMove);
   window.removeEventListener('pointerup', onUp);
   window.removeEventListener('pointercancel', onCancel);
  };
  const suppressSyntheticClick = () => {
   secondaryItemAction.current = actionKey;
   if (secondaryItemActionTimer.current !== null) window.clearTimeout(secondaryItemActionTimer.current);
   secondaryItemActionTimer.current = window.setTimeout(() => {
    secondaryItemAction.current = null;
    secondaryItemActionTimer.current = null;
   }, 400);
  };
  const finish = (finishEvent: PointerEvent, canceled: boolean) => {
   if (finishEvent.pointerId !== pointerId) return;
   cleanup();
   if (secondaryPointerCleanup.current === cleanup) secondaryPointerCleanup.current = null;
   suppressSyntheticClick();
   if (!canceled && !didMove) setLootDestination(next);
  };
  const onMove = (moveEvent: PointerEvent) => {
   if (moveEvent.pointerId !== pointerId) return;
   if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) >= 10) didMove = true;
  };
  const onUp = (upEvent: PointerEvent) => finish(upEvent, false);
  const onCancel = (cancelEvent: PointerEvent) => finish(cancelEvent, true);
  secondaryPointerCleanup.current = cleanup;
  window.addEventListener('pointermove', onMove, {passive:true});
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
 };
 const handleDestinationClick = (next: 'inventory'|'mount') => {
  const actionKey = `destination:${next}`;
  if (secondaryItemAction.current === actionKey) {
   secondaryItemAction.current = null;
   if (secondaryItemActionTimer.current !== null) window.clearTimeout(secondaryItemActionTimer.current);
   secondaryItemActionTimer.current = null;
   return;
  }
  setLootDestination(next);
 };
 return <div className="mobile-take-cart">
  <div className="mobile-take-cart-columns">
   <div className="mobile-take-cart-list" aria-label="Loot sources">
   <button type="button" disabled={cargo.isBusy} data-terminal-take-source="ground" aria-pressed={cart.source === 'ground'} onClick={() => {
    if (lastHoveredSource.current !== 'ground') haptic?.(10);
    lastHoveredSource.current = 'ground';
    cart.selectSource(null);
   }}>Ground</button>
    {cart.sources.map(source => <button type="button" key={source.key} disabled={cargo.isBusy} data-terminal-take-source={source.key} aria-pressed={cart.source === source.key} onClick={() => {
     if (lastHoveredSource.current !== source.key) haptic?.(10);
     lastHoveredSource.current = source.key;
     cart.selectSource(source);
    }}>{source.label}</button>)}
   </div>
   <div className="mobile-take-cart-list" aria-label="Available items">
    {immediateLoot && <div className="mobile-take-destination" role="group" aria-label="Loot destination">
     <span className="mobile-take-destination-label">Loot to</span>
     <button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'inventory'} onPointerDown={event => handleDestinationPointerDown(event, 'inventory')} onClick={() => handleDestinationClick('inventory')}>You</button>
     <button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'mount'} onPointerDown={event => handleDestinationPointerDown(event, 'mount')} onClick={() => handleDestinationClick('mount')}>Mount</button>
    </div>}
    {!immediateLoot && visibleItems.length > 0 && <button type="button" disabled={cargo.isBusy} className="mobile-take-all" onClick={cart.selectAll}>Select all</button>}
    {cart.loading ? <span className="mobile-take-empty">Checking…</span> : visibleItems.length ? visibleItems.map(item => <button type="button" key={item.key} data-terminal-take-item={item.key} className={firedItemKey === item.key ? 'is-fired' : undefined} aria-pressed={immediateLoot ? undefined : Boolean(cart.selected[`${cart.source}\u0000${item.key}`])}
     onPointerDown={event => {
      if (!immediateLoot || cargo.isBusy || event.pointerType !== 'touch' || event.isPrimary) return;
      secondaryPointerCleanup.current?.();
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const sourceKey = cart.source;
      const sourceValue = cart.sources.find(entry => entry.key === sourceKey)?.value;
      let didMove = false;
      const cleanup = () => {
       window.removeEventListener('pointermove', onMove);
       window.removeEventListener('pointerup', onUp);
       window.removeEventListener('pointercancel', onCancel);
      };
      const suppressSyntheticClick = () => {
       secondaryItemAction.current = item.key;
       if (secondaryItemActionTimer.current !== null) window.clearTimeout(secondaryItemActionTimer.current);
       secondaryItemActionTimer.current = window.setTimeout(() => {
        secondaryItemAction.current = null;
        secondaryItemActionTimer.current = null;
       }, 400);
      };
      const finish = (finishEvent: PointerEvent, canceled: boolean) => {
       if (finishEvent.pointerId !== pointerId) return;
       cleanup();
       if (secondaryPointerCleanup.current === cleanup) secondaryPointerCleanup.current = null;
       suppressSyntheticClick();
       if (!canceled && !didMove) getItem(item, sourceKey, sourceValue);
      };
      const onMove = (moveEvent: PointerEvent) => {
       if (moveEvent.pointerId !== pointerId) return;
       if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) >= 10) didMove = true;
      };
      const onUp = (upEvent: PointerEvent) => finish(upEvent, false);
      const onCancel = (cancelEvent: PointerEvent) => finish(cancelEvent, true);
      secondaryPointerCleanup.current = cleanup;
      window.addEventListener('pointermove', onMove, {passive:true});
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
     }}
     disabled={cargo.isBusy}
     onClick={() => {
      if (secondaryItemAction.current === item.key) {
       secondaryItemAction.current = null;
       if (secondaryItemActionTimer.current !== null) window.clearTimeout(secondaryItemActionTimer.current);
       secondaryItemActionTimer.current = null;
       return;
      }
      if (!immediateLoot) { cart.toggle(item); return; }
      getItem(item);
     }}>{item.label}</button>) : <span className="mobile-take-empty">Nothing here.</span>}
   </div>
  </div>
  {cargo.status && <div role="status">{cargo.status}</div>}
  {!immediateLoot && <div className="mobile-take-cart-footer"><button type="button" disabled={cargo.isBusy} onClick={onClose}>Close</button><button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'inventory'} onClick={() => setDestination('inventory')}>You</button><button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'mount'} onClick={() => setDestination('mount')}>Mount</button><button type="button" disabled={!cart.count || cart.disabled || cargo.isBusy} onClick={() => { if (destination === 'mount') cargo.transferLootToMount(cart.transferItems(), 'mount'); else {cart.commands().forEach(command => executeCommandPanelInput(controller.game, command, false, false, false, false, {fromUi:true, shouldFocus:false})); onClose();} }}>Get ({cart.count})</button></div>}
 </div>;
};
