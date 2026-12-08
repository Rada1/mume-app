/** @file mobileTerminalPointedTarget.test.ts - Held menus identify the target used on release. */
import { describe, expect, it } from 'vitest';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';
import { findSelectedTerminalTarget } from './mobileTerminalPointedTarget';

const corpse: CommandActionTargetEntry = { id: 'room-corpse', label: 'corpse of an orc', context: 'corpse', keyword: 'corpse', category: 'cat-corpse', group: 'objects', scope: 'room' };

describe('held target selection', () => {
    it('matches a selected log object to its room target', () => {
        expect(findSelectedTerminalTarget([corpse], { id: 'log-corpse', context: 'corpse' })).toBe(corpse);
    });
    it('does not highlight an arbitrary target when selectors are ambiguous', () => {
        expect(findSelectedTerminalTarget([corpse, { ...corpse, id: 'other' }], { id: 'log-corpse', context: 'corpse' })).toBeUndefined();
        expect(findSelectedTerminalTarget([corpse, { ...corpse, id: 'other' }], { id: 'other', context: 'corpse' })?.id).toBe('other');
    });
});
