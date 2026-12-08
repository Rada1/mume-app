/** @file focusVisibleCommandInput.ts - Focus the active command bar during a user gesture. */

// --- Focus Section ---
export const focusVisibleCommandInput = (): void => {
    if (typeof document === 'undefined') return;
    const inputs = Array.from(document.querySelectorAll<HTMLElement>('#mud-input'));
    const visible = inputs.find(input => input.getClientRects().length > 0);
    (visible || inputs[0])?.focus({ preventScroll: true });
};
