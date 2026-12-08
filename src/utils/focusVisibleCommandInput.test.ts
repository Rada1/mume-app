// @vitest-environment jsdom
/** @file focusVisibleCommandInput.test.ts - Focus the visible mobile command bar. */
import { afterEach, expect, it, vi } from 'vitest';
import { focusVisibleCommandInput } from './focusVisibleCommandInput';

// --- Visible input selection ---
afterEach(() => { document.body.innerHTML = ''; });
it('focuses the visible input when another command bar is hidden', () => {
    document.body.innerHTML = '<textarea id="mud-input"></textarea><textarea id="mud-input"></textarea>';
    const [hidden, visible] = document.querySelectorAll<HTMLTextAreaElement>('#mud-input');
    vi.spyOn(hidden, 'getClientRects').mockReturnValue({ length: 0 } as DOMRectList);
    vi.spyOn(visible, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList);
    focusVisibleCommandInput();
    expect(document.activeElement).toBe(visible);
});
