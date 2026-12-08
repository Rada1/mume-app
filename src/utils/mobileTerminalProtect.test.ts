/** @file mobileTerminalProtect.test.ts - Protect and learned Rescue commands. */
import { expect, it } from 'vitest';
import { getProtectTileCommands } from './mobileTerminalProtect';

// --- Skill availability ---
it('offers Rescue only when learned', () => {
    expect(getProtectTileCommands([], false).map(button => button.command)).toEqual(['protect %n']);
    expect(getProtectTileCommands([], true).map(button => button.command)).toEqual(['protect %n', 'rescue %n']);
});
