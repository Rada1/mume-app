// @vitest-environment jsdom
/** @file shopPurchaseContinuity.test.tsx - Confirm shop selections follow successful purchases. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useObjectActionTracker } from './useObjectActionTracker';
import { useUIStore } from '../../stores/useUIStore';
import type { DrawerLine } from '../../types';

// --- Purchase response ---
afterEach(() => useUIStore.getState().setUI({selectedObjects:[], selectedObjectIds:new Set(), selectedTarget:null, popoverState:null}));
it('moves the selected stock item to its numbered inventory target only after success', () => {
 const selected = {id:'shop:2671', category:'cat-shop-stock', setId:'inline-shopitem', context:'2671', displayName:'a plain leather belt'};
 useUIStore.getState().setUI({selectedObjects:[selected], selectedObjectIds:new Set([selected.id]), selectedTarget:selected,
  popoverState:{x:0,y:0,type:'menu',entityId:selected.id,...selected}});
 let inventory: DrawerLine[] = [{id:'old',text:'a plain leather belt',html:'',isItem:true,context:'belt'}];
 const {result} = renderHook(() => useObjectActionTracker({capture:{hasSession:()=>false} as never,
  inventoryLines:inventory, eqLines:[], setInventoryLines: update => {inventory = typeof update === 'function' ? update(inventory) : update;},
  setEqLines:vi.fn(), extractNoun:()=> 'belt', ansiConvert:{toHtml:value=>value}}));
 act(() => window.dispatchEvent(new CustomEvent('mume-command-sent',{detail:{cmd:'buy 2671'}})));
 act(() => result.current.trackAction('You cannot afford that.', 'You cannot afford that.'));
 expect(useUIStore.getState().selectedTarget?.category).toBe('cat-shop-stock');
 act(() => result.current.trackAction('You now have a plain leather belt.', 'You now have a plain leather belt.'));
 expect(inventory).toHaveLength(2);
 expect(useUIStore.getState().selectedTarget).toMatchObject({id:inventory[1].id, category:'cat-inventory-object',context:'2.belt'});
 expect(useUIStore.getState().popoverState).toMatchObject({entityId:inventory[1].id,category:'cat-inventory-object',context:'2.belt'});
});
