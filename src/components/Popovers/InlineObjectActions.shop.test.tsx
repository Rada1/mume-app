// @vitest-environment jsdom
/** @file InlineObjectActions.shop.test.tsx - Shop actions follow selected object location. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { useCommandTreeController } from '../../hooks/useCommandTreeController';
import type { CommandActionTargetEntry } from '../../objects/commandActionTargetModel';
import { InlineObjectActions } from './InlineObjectActions';

afterEach(cleanup);

it('offers shop actions when a selected item moves into inventory at a shop', () => {
 const executeCommand = vi.fn();
 const controller = { game:{initAudio:vi.fn(), isSoundEnabled:false, executeCommand, inlineCategories:[], entities:{}, roomNpcs:[], roomPlayers:[]},
  vitals:{groupMembers:[]}, menuButtons:[], actionGroups:[], entries:[], shop:{atShop:true} } as unknown as ReturnType<typeof useCommandTreeController>;
 const item: CommandActionTargetEntry = {id:'sword',label:'a sword',context:'sword',keyword:'sword',category:'cat-room-object',group:'objects',scope:'room'};
 const view = render(<InlineObjectActions controller={controller} targets={[item]} close={vi.fn()} />);
 expect(screen.queryByRole('button', {name:'Sell'})).toBeNull();
 view.rerender(<InlineObjectActions controller={controller} targets={[{...item,category:'cat-inventory-object',group:'inventory',scope:'self'}]} close={vi.fn()} />);
 for (const verb of ['Sell','Mend','Value']) expect(screen.getByRole('button', {name:verb})).toBeTruthy();
 fireEvent.click(screen.getByRole('button', {name:'Sell'}));
 expect(executeCommand).toHaveBeenCalledWith('sell sword',false,false,false,false,{shouldFocus:false,fromUi:true});
 view.rerender(<InlineObjectActions controller={{...controller,shop:{...controller.shop,atShop:false}}} targets={[{...item,category:'cat-inventory-object',group:'inventory',scope:'self'}]} close={vi.fn()} />);
 expect(screen.queryByRole('button', {name:'Sell'})).toBeNull();
});

it('offers only Get for an item inside a container and includes its source', () => {
 const executeCommand = vi.fn();
 const controller = { game:{initAudio:vi.fn(), isSoundEnabled:false, executeCommand, inlineCategories:[], entities:{}, roomNpcs:[], roomPlayers:[]},
  vitals:{groupMembers:[]}, menuButtons:[], actionGroups:[], entries:[], shop:{atShop:true} } as unknown as ReturnType<typeof useCommandTreeController>;
 const item: CommandActionTargetEntry = {id:'skin',label:'a water skin',context:'skin',keyword:'skin',category:'cat-container-item',group:'inventory',scope:'self',parentNoun:'satchel'};
 render(<InlineObjectActions controller={controller} targets={[item]} close={vi.fn()} />);
 expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Get']);
 fireEvent.click(screen.getByRole('button', {name:'Get'}));
 expect(executeCommand).toHaveBeenCalledWith('get skin satchel',false,false,false,false,{shouldFocus:false,fromUi:true});
});
