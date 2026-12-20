/** @file logEmphasis.test.ts — Full-opacity game notices remain narrowly scoped. */
import { expect, it } from 'vitest';
import type { Message } from '../types';
import { isFullOpacityNotice } from './logEmphasis';

// --- Logic Section ---
it('keeps door blur notices fully visible without highlighting chat', () => {
    const notice: Message = { id: 'blur', type: 'game', html: '', textRaw: 'The greatgate to the west seems to blur for a while.', timestamp: 1 };
    expect(isFullOpacityNotice(notice)).toBe(true);
    expect(isFullOpacityNotice({ ...notice, type: 'snoop', textOnly: 'The iron-bound door to the northeast seems to blur for a while.' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, isComm: true })).toBe(false);
    expect(isFullOpacityNotice({ ...notice, textOnly: 'The greatgate to the west seems to open.' })).toBe(false);
});

it('recognizes the backstab notice in game and snooped output, but not chat or other text', () => {
    const notice: Message = { id: '1', type: 'game', html: '', textRaw: '\x1b[32mYou begin to move silently to the back of your victim...\x1b[0m', timestamp: 1 };
    expect(isFullOpacityNotice(notice)).toBe(true);
    expect(isFullOpacityNotice({ ...notice, type: 'snoop' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, textOnly: 'You start to concentrate...' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, textOnly: 'You carefully examine the ground around you, looking for tracks...' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, textOnly: '**Dharbonk** begins some strange incantations...' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, type: 'snoop', textOnly: 'An orc begins some strange incantations...' })).toBe(true);
    expect(isFullOpacityNotice({ ...notice, isComm: true, textOnly: 'Dharbonk begins some strange incantations...' })).toBe(false);
    expect(isFullOpacityNotice({ ...notice, isComm: true })).toBe(false);
    expect(isFullOpacityNotice({ ...notice, textOnly: 'You begin to move silently away.' })).toBe(false);
});

it('recognizes spell completion messages and magic ripples in game, combat, and snoop output', () => {
    const base: Message = { id: '2', type: 'combat', html: '', textRaw: '', timestamp: 2 };
    const lightning = 'The lightning bolt hits *Raye the Noldorin Elf* with full impact.';
    const fireball = 'Your fireball completely envelops *a Dwarf* in flames.';

    expect(isFullOpacityNotice({ ...base, type: 'game', textOnly: lightning })).toBe(true);
    expect(isFullOpacityNotice({ ...base, type: 'combat', textOnly: lightning })).toBe(true);
    expect(isFullOpacityNotice({ ...base, type: 'snoop', textOnly: lightning })).toBe(true);
    expect(isFullOpacityNotice({ ...base, type: 'combat', textOnly: fireball })).toBe(true);
    expect(isFullOpacityNotice({ ...base, type: 'game', textOnly: 'Other text.', isMagicRipple: true })).toBe(true);

    expect(isFullOpacityNotice({ ...base, isComm: true, textOnly: lightning })).toBe(false);
    expect(isFullOpacityNotice({ ...base, isSocial: true, textOnly: lightning })).toBe(false);
    expect(isFullOpacityNotice({ ...base, isComm: true, isMagicRipple: true, textOnly: 'Other text.' })).toBe(false);
});
