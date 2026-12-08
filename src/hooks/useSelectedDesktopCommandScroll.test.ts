/** @file useSelectedDesktopCommandScroll.test.ts - Selected command visibility regression. */
// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { revealSelectedCommand } from './useSelectedDesktopCommandScroll';

// --- Scroll only the action list ---
it('centers an offscreen selected action and leaves visible actions alone', () => {
    const list = document.createElement('div');
    const row = document.createElement('button');
    row.dataset.terminalVerb = 'drop %n';
    list.append(row);
    Object.defineProperty(list, 'clientHeight', { value: 200 });
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 300 } as DOMRect);
    const geometry = vi.spyOn(row, 'getBoundingClientRect').mockReturnValue({ top: 500, bottom: 530, height: 30 } as DOMRect);
    revealSelectedCommand(list, 'drop %n');
    expect(list.scrollTop).toBe(315);
    geometry.mockReturnValue({ top: 190, bottom: 220, height: 30 } as DOMRect);
    revealSelectedCommand(list, 'drop %n');
    expect(list.scrollTop).toBe(315);
    revealSelectedCommand(list, 'wear %n');
    expect(list.scrollTop).toBe(315);
});
