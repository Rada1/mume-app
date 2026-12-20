/** @file useRosterActivity.inline.test.ts - Local dialogue and socials appear beside their actor. */
import { expect, it } from 'vitest';
import { projectSceneOutput } from './useMumeTwoScene';
import { projectInlineActivity } from './useRosterActivity';
import type { Message } from '../types';
import type { CommandActionTargetEntry } from '../objects/commandActionTargetModel';

// --- Logic Section: Inline activity and expiry ---
it('projects matched speech and socials without replacing the stored room description', () => {
    const orc: CommandActionTargetEntry = { id: 'orc', label: 'An orc', keyword: 'orc', context: 'orc',
        category: 'cat-npc', group: 'npcs', scope: 'room' };
    const speech: Message = { id: 'say', timestamp: 10000, type: 'game', html: '', textRaw: "An orc says 'Hello.'" };
    const social: Message = { ...speech, id: 'bow', timestamp: 11000, isSocial: true, textRaw: 'An orc bows deeply.' };
    const output = projectSceneOutput([speech, social], [orc], 11500);
    expect(projectInlineActivity([speech, social], [orc], output).get('orc')?.text).toBe('bows deeply.');
    expect(projectInlineActivity([speech], [orc], projectSceneOutput([speech], [orc], 11500)).get('orc')?.text)
        .toBe('says, “Hello.”');
    expect(projectInlineActivity([speech], [orc], projectSceneOutput([speech], [orc], 20000)).size).toBe(0);
    expect(projectInlineActivity([social], [], projectSceneOutput([social], [], 11500)).size).toBe(0);
});
