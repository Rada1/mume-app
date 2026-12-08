/**
 * @file exitInlineUtils.test.ts
 * @description Tests inline exit tokenization and contextual exit quick-target actions.
 */

import { describe, it, expect } from 'vitest';
import { Tokenizer } from '../services/parser/Tokenizer';
import { getMobileQuickTarget } from './mobileQuickTargetActions';
import { getRoomExitActionTargets } from '../objects/doorActionTargets';
import type { EntityToken } from '../types';

describe('inline exit tokenization and actions', () => {
    it('tokenizes directions inside <exits> as cat-exit inline buttons with door state', () => {
        const tokenizer = new Tokenizer();
        const tokens = tokenizer.tokenize('<exits>Exits: north, (east), [south], =west=.</exits>', {});
        const entities = tokens.filter((t): t is EntityToken => t.type === 'entity');

        expect(entities.map(e => ({
            content: e.content,
            id: e.entityId,
            category: e.metadata?.category,
            context: e.metadata?.context,
            hasDoor: e.metadata?.hasDoor,
            isClosed: e.metadata?.isClosed,
        }))).toEqual([
            { content: 'north', id: 'room-exit:n', category: 'cat-exit', context: 'n', hasDoor: undefined, isClosed: undefined },
            { content: '(east)', id: 'room-exit:e', category: 'cat-exit', context: 'e', hasDoor: true, isClosed: false },
            { content: '[south]', id: 'room-exit:s', category: 'cat-exit', context: 's', hasDoor: true, isClosed: true },
            { content: '=west=', id: 'room-exit:w', category: 'cat-exit', context: 'w', hasDoor: undefined, isClosed: undefined },
        ]);
    });

    it('keeps Exits: none. as plain text', () => {
        const tokenizer = new Tokenizer();
        const tokens = tokenizer.tokenize('<exits>Exits: none.</exits>', {});
        expect(tokens.some(t => t.type === 'entity')).toBe(false);
    });

    it('builds Go / Open / Close / Lock / Unlock / Scout actions based on exit door state', () => {
        const exits = getRoomExitActionTargets({
            n: 101,
            e: { hasDoor: true, closed: false },
            s: { hasDoor: true, closed: true },
            w: { hasDoor: true, closed: true, locked: true },
        });
        const byId = Object.fromEntries(exits.map(entry => [entry.id, entry]));

        expect(getMobileQuickTarget(byId['room-exit:n'], []).actions).toEqual([
            { label: 'Go', command: 'north' },
            { label: 'Scout', command: 'scout n' },
        ]);
        expect(getMobileQuickTarget(byId['room-exit:e'], []).actions).toEqual([
            { label: 'Go', command: 'east' },
            { label: 'Close', command: 'close exit e' },
            { label: 'Scout', command: 'scout e' },
        ]);
        expect(getMobileQuickTarget(byId['room-exit:s'], []).actions).toEqual([
            { label: 'Open', command: 'open exit s' },
            { label: 'Go', command: 'south' },
            { label: 'Lock', command: 'lock exit s' },
            { label: 'Scout', command: 'scout s' },
        ]);
        expect(getMobileQuickTarget(byId['room-exit:w'], []).actions).toEqual([
            { label: 'Unlock', command: 'unlock exit w' },
            { label: 'Go', command: 'west' },
            { label: 'Scout', command: 'scout w' },
        ]);
    });
});
