/** @file mobileConsumePrediction.test.ts - Consumption predictions follow hunger and thirst. */
import { expect, it } from 'vitest';
import { buildSuggestedTerminalTiles } from './mobileTerminalSuggested';
import { MOBILE_TERMINAL_ALL_FAMILIES, createMobileTerminalTileButton } from './mobileTerminalDeck';

// --- Hungry and thirsty fallback ---
it.each([{isHungry:true, verb:'eat'}, {isThirsty:true, verb:'drink'}])('offers Consume when $verb is needed', ({isHungry, isThirsty, verb}) => {
 const spec = MOBILE_TERMINAL_ALL_FAMILIES.find(tile => tile.id === 'food')!;
 const tile = {...spec, commands:[], button:createMobileTerminalTileButton(spec, [])};
 const prediction = buildSuggestedTerminalTiles({tiles:[tile],entries:[],inCombat:false,atShop:false,atPractice:false,groupCount:0,isHungry,isThirsty}).find(item => item.suggestedKey === 'sug-food');
 expect(prediction?.suggestedLabel).toBe('Consume');
 expect(prediction?.suggestedCommand.command).toMatch(new RegExp(`^${verb}\\b`));
 expect(prediction?.commands.map(command => command.command)).toEqual(['eat %n','drink %n']);
});
