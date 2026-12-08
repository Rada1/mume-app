/** @file mobileMountPrediction.test.ts - Mount remains available throughout play. */
import {expect,it} from 'vitest';
import {buildSuggestedTerminalTiles} from './mobileTerminalSuggested';
import {MOBILE_TERMINAL_ALL_FAMILIES,createMobileTerminalTileButton} from './mobileTerminalDeck';
import {createButton} from './buttonFactory';
const spec=MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id==='mount')!;
const commands=[createButton({id:'ride',label:'Ride',command:'ride %n',setId:'Mounts'}),createButton({id:'dismount',label:'Dismount',command:'dismount',setId:'Mounts'})];
const tile={...spec,commands,button:createMobileTerminalTileButton(spec,commands)};
it('keeps Mount visible without a horse, in combat, and while riding',()=>{
 const get=(inCombat:boolean,isRiding:boolean)=>buildSuggestedTerminalTiles({tiles:[tile],entries:[],inCombat,isRiding,atShop:false,atPractice:false,groupCount:0}).find(entry=>entry.suggestedKey==='sug-mount');
 expect(get(false,false)?.suggestedCommand.command).toBe('ride %n');
 expect(get(true,false)).toBeTruthy();
 expect(get(false,true)?.suggestedCommand.command).toBe('lead');
});
