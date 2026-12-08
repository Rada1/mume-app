/** @file mobileTakeAll.test.ts - Quick take handles room sources together. */
import { expect, it } from 'vitest';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getMobileTakeAllCommands } from './mobileTakeAll';
const obj = (label:string, context:string): CommandActionTargetEntry => ({id:context,label,context,keyword:context,category:'cat-room-object',group:'objects',scope:'room'});
it('builds a sweep for the visible sources', () => {
 const coin=obj('a coin','coin'), corpse=obj('corpse of an orc','corpse'), chest=obj('a chest','chest'), other=obj('a chest','2.chest');
 expect(getMobileTakeAllCommands([])).toEqual([]);
 expect(getMobileTakeAllCommands([coin])).toEqual(['get all']);
 expect(getMobileTakeAllCommands([corpse])).toEqual(['get all all.corpse']);
 expect(getMobileTakeAllCommands([coin,corpse,chest,other])).toEqual(['get all','get all all.corpse','open chest','open 2.chest','get all all.chest']);
 expect(getMobileTakeAllCommands([chest])).toEqual(['get all','open chest','get all all.chest']);
});
