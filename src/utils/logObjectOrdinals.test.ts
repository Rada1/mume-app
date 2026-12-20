/** @file logObjectOrdinals.test.ts - Duplicate log objects keep distinct selectors and locations. */
import { expect, it } from 'vitest';
import type { EntityToken, Message } from '../types';
import { numberLogObjects } from './logObjectOrdinals';

// --- Listing changes ---
it('renumbers growing, edited, split and rolled-over listings', () => {
 const [a,b,c] = ['a','b','c'].map(id => row(id, 'cat-inventory-object'));
 const prompt: Message = { ...b, type: 'prompt' };
 const contexts = (input: Message[]) => numberLogObjects(input).map(
  message => (message.tokens![0] as EntityToken).metadata?.context);
 expect(contexts([a,b])).toEqual(['1.meat','2.meat']);
 expect(contexts([a,b,c])).toEqual(['1.meat','2.meat','3.meat']);
 expect(contexts([a,row('b','cat-worn-object'),c])).toEqual(['meat','meat','meat']);
 expect(contexts([a,prompt,c])).toEqual(['meat','meat','meat']);
 expect(contexts([b,c,prompt])).toEqual(['1.meat','2.meat','meat']);
});

const row = (id:string, category:string, parent?:string): Message => ({
 id, type:'system', timestamp:0, html:'', textRaw:'a piece of meat', tokens:[{
  type:'entity', entityId:'item:meat', content:'piece of meat', metadata:{kind:'object', category, context:'meat', parent, action:'menu'}
 }]
});

it('numbers duplicates independently in inventory, equipment, containers, and room listings', () => {
 const input = [row('i1','cat-inventory-object'), row('i2','cat-inventory-object'),
  row('e1','cat-worn-object'), row('e2','cat-worn-object'),
  row('c1','cat-container-item','bag'), row('c2','cat-container-item','bag'),
  row('r1','cat-room-object'), row('r2','cat-room-object')];
 const result = numberLogObjects(input);
 const tokens = result.map(message => message.tokens![0] as EntityToken);
 expect(tokens.map(token => token.metadata?.context)).toEqual(['1.meat','2.meat','1.meat','2.meat','1.meat','2.meat','1.meat','2.meat']);
 expect(tokens.map(token => token.metadata?.displayOrdinal)).toEqual([1,2,1,2,1,2,1,2]);
 expect(new Set(tokens.map(token => token.entityId)).size).toBe(8);
 expect((input[0].tokens![0] as EntityToken).metadata?.context).toBe('meat');
});

it('keeps separate responses and distinct container contents independent', () => {
 const input = [row('a','cat-container-item','bag'), row('b','cat-container-item','chest'),
  {id:'command',type:'user',timestamp:0,html:'',textRaw:'inventory'} as Message, row('c','cat-inventory-object')];
 const result = numberLogObjects(input);
 expect(result[0]).toBe(input[0]);
 expect(result[1]).toBe(input[1]);
 expect(result[3]).toBe(input[3]);
});

it('numbers repeated room creatures without mixing them across rooms', () => {
 const wolf = (id:string): Message => ({id,type:'system',timestamp:0,html:'',textRaw:'a demon wolf lurks here',
  isRoomContentsLine:true,roomSection:'mobs',tokens:[{type:'entity',entityId:'npc:wolf',content:'demon wolf',metadata:{kind:'npc',category:'cat-npc',context:'wolf'}}]});
 const room = {id:'room',type:'system',timestamp:0,html:'',textRaw:'Cavern',isRoomName:true} as Message;
 const result = numberLogObjects([wolf('a'),wolf('b'),room,wolf('c')]);
 expect((result[0].tokens![0] as EntityToken).metadata?.context).toBe('1.wolf');
 expect((result[1].tokens![0] as EntityToken).metadata?.context).toBe('2.wolf');
 expect((result[0].tokens![0] as EntityToken).metadata?.displayOrdinal).toBe(1);
 expect((result[1].tokens![0] as EntityToken).metadata?.displayOrdinal).toBe(2);
 expect((result[3].tokens![0] as EntityToken).metadata?.displayOrdinal).toBeUndefined();
});

it('preserves object identity for unchanged numbered rows when new messages are appended', () => {
 const input = [row('i1', 'cat-inventory-object'), row('i2', 'cat-inventory-object')];
 const first = numberLogObjects(input);
 const second = numberLogObjects([...input, { id: 'tail', type: 'system', timestamp: 1, html: '', textRaw: 'Ok.' }]);
 expect(second[0]).toBe(first[0]);
 expect(second[1]).toBe(first[1]);
});
