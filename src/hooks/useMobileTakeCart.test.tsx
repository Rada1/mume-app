// @vitest-environment jsdom
/** @file useMobileTakeCart.test.tsx - Cart selections and bulk commands across sources. */
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useMobileTakeCart } from './useMobileTakeCart';

const data = vi.hoisted(() => ({selected: null as string | null, items:[{key:'one',label:'Sword',value:'1.sword'},{key:'two',label:'Sword',value:'2.sword'}]}));
vi.mock('./useCommandTreeGetFrom', () => ({useCommandTreeGetFrom: () => ({
 fromSections:[{meta:'room',targets:[{key:'body',value:'2.corpse',label:'Corpse',category:'corpse',meta:'room'}]}],
 selected:data.selected ? {key:'body'} : null,
 individualItems:data.items,
 loading:false, disabled:false, selectContainer:() => {data.selected='body';}, clearSelection:() => {data.selected=null;}
})}));
vi.mock('../objects/roomTargetSuggestions', () => ({getRoomTargetSuggestions: () => [{key:'coin',label:'Coin',value:'coin'}]}));

it('keeps selections across sources and uses one bulk corpse command for select all', () => {
 const controller = {game:{roomNum:1,roomItems:[]}};
 const {result,rerender} = renderHook(() => useMobileTakeCart(controller as never));
 act(() => result.current.toggle(result.current.items[0]));
 act(() => result.current.selectSource(result.current.sources[0]));
 rerender();
 act(() => result.current.selectAll());
 expect(result.current.count).toBe(3);
 expect(result.current.commands()).toEqual(['get all 2.corpse','get coin']);
 act(() => result.current.toggle(result.current.items[0]));
 expect(result.current.commands()).toEqual(['get 2.sword 2.corpse','get coin']);
});

it('groups selected mail inside a corpse without getting unselected contents', () => {
 data.selected = null;
 data.items = [{key:'one',label:'chain mail helm',value:'helm'},{key:'two',label:'chain mail sleeves',value:'sleeves'},{key:'three',label:'ring',value:'ring'}];
 const controller = {game:{roomNum:1,roomItems:[]}};
 const {result,rerender} = renderHook(() => useMobileTakeCart(controller as never));
 act(() => result.current.selectSource(result.current.sources[0])); rerender();
 act(() => result.current.toggle(result.current.items[0]));
 act(() => result.current.toggle(result.current.items[1]));
 expect(result.current.commands()).toEqual(['get all.mail 2.corpse']);
});
