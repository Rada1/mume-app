/** @file Tokenizer.occupants.test.ts — Character names match whole words. */
import { expect, it } from 'vitest';
import { Tokenizer } from './Tokenizer';
import { numberLogObjects } from '../../utils/logObjectOrdinals';
import type { EntityToken, GmcpOccupant, Message } from '../../types';

// --- Room character matching ---
it('keeps a slavemaster separate from similarly named slaves', () => {
    const occupants = [
        { id: 1, name: 'slave', keyword: 'slave' },
        { id: 2, name: 'slave', keyword: 'slave' },
        { id: 3, name: 'slavemaster', keyword: 'slavemaster' },
    ] as GmcpOccupant[];
    const tokenizer = new Tokenizer();
    const messages = ['orc slavemaster', 'elven slave', 'elven slave'].map((name, index): Message => ({
        id: String(index), type: 'system', timestamp: 0, html: '', textRaw: name,
        isRoomContentsLine: true,
        tokens: tokenizer.tokenize(`<character>${name}</character>`, { currentOccupants: occupants }, 'room', true),
    }));
    const tokens = numberLogObjects(messages).map(message => message.tokens?.find(token => token.type === 'entity') as EntityToken);
    expect(tokens.map(token => token.metadata?.context)).toEqual(['slavemaster', '1.slave', '2.slave']);
    expect(tokens.map(token => token.metadata?.displayOrdinal)).toEqual([undefined, 1, 2]);
});
