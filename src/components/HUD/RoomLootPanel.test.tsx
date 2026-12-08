// @vitest-environment jsdom
/** @file RoomLootPanel.test.tsx — Direct ground and corpse loot actions. */
import React from 'react';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {RoomLootPanel} from './RoomLootPanel';
import {useSettingsStore} from '../../stores/useSettingsStore';
import type {DrawerLine} from '../../types';

// --- Direct Get workflow ---
const originalRetro = useSettingsStore.getState().isRetroMode;
beforeEach(() => useSettingsStore.setState({isRetroMode:false}));
afterEach(() => { cleanup(); useSettingsStore.setState({isRetroMode:originalRetro}); });
it('gets ground objects directly and navigates to numbered corpse contents', () => {
 const corpse = {id:'corpse-2',label:'corpse of a rider',commandTarget:'2.rider-corpse',containerId:'body-2'};
 const groundLootItems = [{id:'ground-2',label:'piece of cheese',commandTarget:'2.cheese'}];
 const examineCorpse=vi.fn(), lootCorpse=vi.fn(), lootAllValuables=vi.fn(), executeCorpseCommand=vi.fn(), executeCommand=vi.fn(), transferLootToMount=vi.fn(), setGiveLootToMount=vi.fn();
 const lines: DrawerLine[] = [
  {id:'one',text:'a piece of cheese',html:'',context:'cheese',isItem:true},
  {id:'two',text:'a piece of cheese',html:'',context:'cheese',isItem:true}
 ];
 const props = {isMobile:false, roomCorpses:[corpse], groundLootItems, cargoBusy:false, corpseContents:{},
  examineCorpse, lootCorpse, lootAllValuables, executeCorpseCommand, executeCommand, onClose:vi.fn(), transferLootToMount,
  giveLootToMount:false, setGiveLootToMount, recipientTarget:'mount', setRecipientTarget:vi.fn(), mounts:[]};
 const {rerender}=render(<RoomLootPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'All'}));
 expect(executeCommand).toHaveBeenCalledWith('get all');
 fireEvent.click(screen.getByRole('button',{name:'Valuables'}));
 expect(lootAllValuables).toHaveBeenCalledOnce();
 fireEvent.click(screen.getByRole('button',{name:'piece of cheese'}));
 expect(executeCommand).toHaveBeenCalledWith('get 2.cheese');
 fireEvent.click(screen.getByRole('button',{name:'corpse of a rider'}));
 expect(examineCorpse).toHaveBeenCalledWith(corpse);
 expect(screen.getByText('Examining…')).toBeTruthy();
 rerender(<RoomLootPanel {...props} corpseContents={{'body-2':lines}}/>);
 fireEvent.click(screen.getByRole('button',{name:'All'}));
 expect(lootCorpse).toHaveBeenCalledWith(corpse);
 fireEvent.click(screen.getAllByRole('button',{name:'a piece of cheese'})[1]);
 expect(executeCorpseCommand).toHaveBeenCalledWith(corpse, 'get 2.cheese 2.rider-corpse');
 expect(screen.getByRole('dialog',{name:'Get items'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Back to ground items'}));
 expect(screen.getByRole('button',{name:'piece of cheese'})).toBeTruthy();
 fireEvent.click(screen.getByRole('switch',{name:'Loot to mount'}));
 expect(setGiveLootToMount).toHaveBeenCalledWith(true);
 rerender(<RoomLootPanel {...props} giveLootToMount/>);
 fireEvent.click(screen.getByRole('button',{name:'piece of cheese'}));
 expect(transferLootToMount).toHaveBeenCalledWith([{target:'2.cheese',label:'piece of cheese'}], 'mount');
 fireEvent.click(screen.getByRole('button',{name:'corpse of a rider'}));
 rerender(<RoomLootPanel {...props} giveLootToMount corpseContents={{'body-2':lines}}/>);
 fireEvent.click(screen.getByRole('button',{name:'All'}));
 expect(transferLootToMount).toHaveBeenCalledWith(expect.arrayContaining([{id:'two',target:'2.cheese',label:'a piece of cheese'}]), 'mount', corpse);
 expect(screen.queryByText(/<.*>/)).toBeNull();
});

it('embeds the corpse-only loot controls with valuables and mount transfer', () => {
 const corpse = {id:'corpse',label:'corpse of a guard',commandTarget:'guard-corpse',containerId:'body'};
 const examineCorpse=vi.fn(), lootAllValuables=vi.fn(), transferLootToMount=vi.fn(), executeCommand=vi.fn();
 const props = {isMobile:true, embedded:true, roomCorpses:[corpse], groundLootItems:[], cargoBusy:false,
  corpseContents:{body:[{id:'one',text:'a steel knife',html:'',context:'knife',isItem:true}]},
  examineCorpse, lootCorpse:vi.fn(), lootAllValuables, executeCorpseCommand:vi.fn(), executeCommand, onClose:vi.fn(),
  transferLootToMount, giveLootToMount:true, setGiveLootToMount:vi.fn(), recipientTarget:'mount', setRecipientTarget:vi.fn(), mounts:[]};
 render(<RoomLootPanel {...props}/>);
 expect(screen.getByRole('region',{name:'Get items'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Get All'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Valuables'}));
 expect(lootAllValuables).toHaveBeenCalledOnce();
 fireEvent.click(screen.getByRole('button',{name:'corpse of a guard'}));
 expect(examineCorpse).toHaveBeenCalledWith(corpse);
 fireEvent.click(screen.getByRole('button',{name:'Get All'}));
 expect(transferLootToMount).toHaveBeenCalledWith(expect.arrayContaining([{id:'one',target:'knife',label:'a steel knife'}]),'mount',corpse);
 expect(executeCommand).not.toHaveBeenCalled();
});
