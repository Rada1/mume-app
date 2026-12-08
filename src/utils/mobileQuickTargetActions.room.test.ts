/** @file mobileQuickTargetActions.room.test.ts — Room names expose the room examination command. */
import { expect, it } from 'vitest';
import { getMobileQuickTarget } from './mobileQuickTargetActions';

it('offers only examine for a room name', () => {
    const result = getMobileQuickTarget({
        id: 'room:cosy room', label: 'Cosy Room', keyword: 'cosy room', context: 'Cosy Room',
        category: 'cat-room', group: 'objects', scope: 'room'
    }, []);
    expect(result.actions).toEqual([{ label: 'Examine', command: 'examine' }]);
});

it('offers wear alongside other inventory actions for an unclassified object', () => {
    const result = getMobileQuickTarget({
        id:'object', label:'a curious trinket', keyword:'trinket', context:'trinket',
        category:'cat-inventory-object', group:'inventory', scope:'self'
    }, []);
    expect(result.actions).toContainEqual({label:'Wear', command:'wear trinket'});
    expect(result.actions).toContainEqual({label:'Hold', command:'hold trinket'});
});

it('offers wear for a cloak even when unrelated traits also match', () => {
    const result = getMobileQuickTarget({
        id:'cloak', label:'forest green cloak', keyword:'cloak', context:'cloak',
        category:'cat-inventory-object', group:'inventory', scope:'self',
        gearRow:{ line:{ id:'cloak', text:'a forest green cloak (well-maintained); it glows blue', rawText:'a forest green cloak near a waterskin', isItem:true } }
    } as Parameters<typeof getMobileQuickTarget>[0], []);
    expect(result.actions).toContainEqual({label:'Wear', command:'wear cloak'});
    expect(result.actions.map(action => action.label)).not.toContain('Hold');
    expect(result.actions.map(action => action.label)).not.toContain('Drink');
});
