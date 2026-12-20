/** @file useObsidianQuickSettings.test.ts — Terminal posture shortcuts. */
import { expect, it } from 'vitest';
import { terminalPostureCommand } from './useObsidianQuickSettings';

// --- One command per posture tap ---
it.each([
    ['standing', 'rest'],
    ['resting', 'stand'],
    ['sitting', 'stand'],
    ['sleeping', 'wake'],
])('uses %s posture to send %s', (position, command) => {
    expect(terminalPostureCommand(position)).toBe(command);
});
