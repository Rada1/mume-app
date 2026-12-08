// @vitest-environment jsdom
/** @file MobileUtilityPopover.test.tsx - Anchored people and chat popovers. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobileUtilityPopover } from './MobileUtilityPopover';

// --- Anchor and dismissal ---
afterEach(cleanup);
it.each(['people', 'chat'] as const)('places %s in a floating popover and dismisses outside', panel => {
    const close = vi.fn();
    render(<><button id={`mobile-${panel}-trigger`}>{panel}</button><MobileUtilityPopover panel={panel} onClose={close}>
        <div>Panel contents</div></MobileUtilityPopover></>);
    expect(screen.getByText('Panel contents').closest('.mobile-terminal-utility-popover')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(close).toHaveBeenCalledOnce();
});
