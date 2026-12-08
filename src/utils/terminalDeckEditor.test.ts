/** @file terminalDeckEditor.test.ts - Tile replacement preserves the nine positions. */
import { expect, it } from 'vitest';
import { createButton } from './buttonFactory';
import { MOBILE_TERMINAL_TILES } from './mobileTerminalDeck';
import type { SuggestedTerminalTile } from './mobileTerminalSuggested';
import { resolveTerminalDeckSlots } from './terminalDeckEditor';

// --- Independent positions ---
it('replaces the fight position without adding or shifting tiles, including an existing filter', () => {
    const command = createButton({ id: 'test', label: 'Test', command: 'look', setId: 'items' });
    const spec = MOBILE_TERMINAL_TILES.find(tile => tile.id === 'fight')!;
    const make = (key: string): SuggestedTerminalTile => ({ ...spec, commands: [command], button: command,
        suggestedKey: key, suggestedLabel: key, suggestedAccent: '', suggestedCommand: command });
    const defaults = Array.from({ length: 9 }, (_, index) => make(`tile-${index}`));
    const result = resolveTerminalDeckSlots(defaults, defaults, { 2: 'tile-5' });
    expect(result).toHaveLength(9);
    expect(result.map(tile => tile.suggestedKey)).toEqual(['tile-0', 'tile-1', 'tile-5', 'tile-3', 'tile-4', 'tile-5', 'tile-6', 'tile-7', 'tile-8']);
});
