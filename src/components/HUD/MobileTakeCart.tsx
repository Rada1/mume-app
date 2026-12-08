/** @file MobileTakeCart.tsx - Clean room loot selection for the Take tile. */
import React from 'react';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import { useMobileTakeCart } from '../../hooks/useMobileTakeCart';
import { executeCommandPanelInput } from '../../hooks/executeCommandPanelInput';
import { useMountCargoActions } from '../../hooks/useMountCargoActions';
import './MobileTakeCart.css';

// --- Selection view ---
export const MobileTakeCart = ({controller, onClose}: {controller: ReturnType<typeof useCommandTreeController>; onClose: () => void}) => {
 const cart = useMobileTakeCart(controller);
 const [destination,setDestination] = React.useState<'inventory'|'mount'>('inventory');
 const cargo = useMountCargoActions({executeCommand:controller.game.executeCommand,inventoryLines:controller.ui.displayInventoryLines || []});
 React.useEffect(() => { if (!cargo.isBusy && /^Gave \d+ items? to the mount\./.test(cargo.status)) cart.clear(); }, [cargo.isBusy, cargo.status]);
 return <div className="mobile-take-cart">
  <div className="mobile-take-cart-columns">
   <div className="mobile-take-cart-list" aria-label="Loot sources">
    <button type="button" aria-pressed={cart.source === 'ground'} onClick={() => cart.selectSource(null)}>Ground</button>
    {cart.sources.map(source => <button type="button" key={source.key} aria-pressed={cart.source === source.key} onClick={() => cart.selectSource(source)}>{source.label}</button>)}
   </div>
   <div className="mobile-take-cart-list" aria-label="Available items">
    {cart.items.length > 0 && <button type="button" className="mobile-take-all" onClick={cart.selectAll}>Select all</button>}
    {cart.loading ? <span className="mobile-take-empty">Checking…</span> : cart.items.length ? cart.items.map(item => <button type="button" key={item.key} aria-pressed={Boolean(cart.selected[`${cart.source}\u0000${item.key}`])} onClick={() => cart.toggle(item)}>{item.label}</button>) : <span className="mobile-take-empty">Nothing here.</span>}
   </div>
  </div>
  {cargo.status && <div role="status">{cargo.status}</div>}
  <div className="mobile-take-cart-footer"><button type="button" disabled={cargo.isBusy} onClick={onClose}>Close</button><button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'inventory'} onClick={() => setDestination('inventory')}>You</button><button type="button" disabled={cargo.isBusy} aria-pressed={destination === 'mount'} onClick={() => setDestination('mount')}>Mount</button><button type="button" disabled={!cart.count || cart.disabled || cargo.isBusy} onClick={() => { if (destination === 'mount') cargo.transferLootToMount(cart.transferItems(), 'mount'); else {cart.commands().forEach(command => executeCommandPanelInput(controller.game, command, false, false, false, false, {fromUi:true, shouldFocus:false})); onClose();} }}>Get ({cart.count})</button></div>
 </div>;
};
