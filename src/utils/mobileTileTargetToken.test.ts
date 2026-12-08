/** @file mobileTileTargetToken.test.ts - Command selectors for tile targets. */
import { expect, it } from 'vitest';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { getMobileTileTargetToken } from './mobileTileTargetToken';
import { getOccupantCommandKeyword } from './occupantKeywordUtils';

// --- Target selectors ---
it('uses the short keyword and keeps duplicate ordinals', () => {
    const entry: CommandActionTargetEntry = { id: 'x', label: 'a fearsome forest orc', keyword: 'orc', context: '2.a fearsome forest orc', category: 'cat-npc', group: 'npcs', scope: 'room' };
    expect(getMobileTileTargetToken(entry)).toBe('2.orc');
    expect(getMobileTileTargetToken({ ...entry, parentNoun: 'pack' })).toBe('2.orc pack');
    expect(getMobileTileTargetToken({ id: 'room-exit:n', label: 'North', keyword: 'n', context: 'exit n', category: 'cat-exit', group: 'objects', scope: 'room', hasDoor: true, isClosed: true })).toBe('exit n');
    expect(getOccupantCommandKeyword({ name: 'a fearsome forest orc warrior', keyword: 'orc' })).toBe('orc');
});
