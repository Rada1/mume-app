/** @file selectedGearBatch.test.ts - Verify safe grouping and numbered selectors. */
import { expect, it } from 'vitest';
import { buildSelectedGearCommands } from './selectedGearBatch';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
const item = (id:string, label:string, context:string): CommandActionTargetEntry => ({id,label,context,keyword:context,category:'cat-inventory-object',group:'inventory',scope:'self'});
it('groups selected mail and leaves unrelated selected items as individual commands', () => {
 const entries = [item('1','chain mail hauberk','hauberk'),item('2','chain mail sleeves','sleeves'),item('3','leather boots','boots'),item('4','ring','ring')];
 expect(buildSelectedGearCommands('drop %n', entries.slice(0,3),entries,true)).toEqual(['drop all.mail','drop boots']);
});
it('never groups a word visible on an unselected item', () => {
 const entries = [item('1','chain mail hauberk','hauberk'),item('2','chain mail sleeves','sleeves'),item('3','chain mail gloves','gloves')];
 expect(buildSelectedGearCommands('drop %n', entries.slice(0,2),entries,true)).toEqual(['drop hauberk','drop sleeves']);
});
it('renumbers remaining selected items when a grouped item had the same selector', () => {
 const entries = [item('1','mail helm','helm'),item('2','mail sleeves','sleeves'),item('3','iron helm','2.helm')];
 expect(buildSelectedGearCommands('drop %n', entries,entries,true)).toEqual(['drop all.mail','drop helm']);
});
it('does not bulk when inventory is not ready', () => {
 const entries = [item('1','mail helm','helm'),item('2','mail sleeves','sleeves')];
 expect(buildSelectedGearCommands('drop %n', entries,entries,false)).toEqual(['drop helm','drop sleeves']);
});
it.each(['drop','wear','mend','remove','sell'])('batches %s and leaves other selected items individual', action => {
 const entries = [item('1','chain mail helm','helm'),item('2','chain mail sleeves','sleeves'),item('3','boots','boots')];
 expect(buildSelectedGearCommands(`${action} %n`, entries,entries,true)).toEqual([`${action} all.mail`,`${action} boots`]);
});
it.each(['get','put','give'])('batches %s while retaining the source or destination', action => {
 const entries = [item('1','chain mail helm','helm'),item('2','chain mail sleeves','sleeves'),item('3','boots','boots')];
 expect(buildSelectedGearCommands(`${action} %n chest`, entries,entries,true)).toEqual([`${action} all.mail chest`,`${action} boots chest`]);
});
it.each(['examine','consider','wield','buy','value','show','hold'])('keeps %s individual', action => {
 const entries = [item('1','mail helm','helm'),item('2','mail sleeves','sleeves')];
 expect(buildSelectedGearCommands(`${action} %n`, entries,entries,true)).toEqual([`${action} helm`,`${action} sleeves`]);
});
it('does not renumber items remaining after mend', () => {
 const entries = [item('1','mail helm','helm'),item('2','mail sleeves','sleeves'),item('3','iron helm','2.helm')];
 expect(buildSelectedGearCommands('mend %n',entries,entries,true)).toEqual(['mend all.mail','mend 2.helm']);
});
