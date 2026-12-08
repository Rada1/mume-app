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
 expect(make([corpse]).filter(entry => ['sug-butcher','sug-drain'].includes(entry.suggestedKey)).map(entry => entry.suggestedCommand.command)).toEqual(['butcher %n']);
 const predictions = make([corpse], true).filter(entry => ['sug-butcher','sug-drain'].includes(entry.suggestedKey));
 expect(predictions.map(entry => entry.suggestedCommand.command)).toEqual(['butcher %n','drain %n']);
 expect(predictions.map(entry => entry.suggestedTarget?.keyword)).toEqual(['corpse','corpse']);
 expect(make([], true).some(entry => entry.suggestedKey === 'sug-drain')).toBe(false);
});
