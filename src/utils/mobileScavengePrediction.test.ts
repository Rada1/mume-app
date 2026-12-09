/** @file mobileScavengePrediction.test.ts - Scavenge suggests corpse actions and available forage. */
import { expect, it } from 'vitest';
import { buildSuggestedTerminalTiles } from './mobileTerminalSuggested';
import { MOBILE_TERMINAL_ALL_FAMILIES, createMobileTerminalTileButton, terminalTileContainsCommand } from './mobileTerminalDeck';
import { createButton } from './buttonFactory';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'loot')!;
const forage = createButton({id:'forage',label:'Forage',command:'forage',setId:'cat-room'});
const butcher = createButton({id:'butcher',label:'Butcher',command:'butcher %n',setId:'trait-corpse'});
const tile = {...spec,commands:[butcher,forage],button:createMobileTerminalTileButton(spec,[butcher,forage])};
const make = (entries:CommandActionTargetEntry[], isOrc = false) => buildSuggestedTerminalTiles({tiles:[tile],entries,inCombat:false,atShop:false,atPractice:false,groupCount:0,isOrc});
it('suggests forage when available and butcher when a corpse is present', () => {
 expect(terminalTileContainsCommand(spec,forage)).toBe(true);
 expect(make([]).find(entry => entry.suggestedKey === 'sug-loot')?.suggestedCommand.command).toBe('forage');
 const corpse:CommandActionTargetEntry = {id:'c',label:'corpse of an orc',context:'corpse',keyword:'corpse',category:'cat-corpse',group:'objects',scope:'room'};
 expect(make([corpse]).find(entry => entry.suggestedKey === 'sug-corpse')?.commands.map(command => command.command)).toEqual(['butcher %n']);
 const prediction = make([corpse], true).find(entry => entry.suggestedKey === 'sug-corpse');
 expect(prediction?.commands.map(entry => entry.command)).toEqual(['butcher %n','drain %n']);
 expect(prediction?.suggestedTarget?.keyword).toBe('corpse');
 expect(make([], true).some(entry => entry.suggestedKey === 'sug-corpse')).toBe(false);
});
