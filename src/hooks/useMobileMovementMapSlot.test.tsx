// @vitest-environment jsdom
/** @file useMobileMovementMapSlot.test.tsx - Mobile map slot follows the log rather than the movement controls. */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useMobileMovementMapSlot } from './useMobileMovementMapSlot';

// --- Mobile map placement ---
afterEach(() => { cleanup(); document.body.innerHTML = ''; });
it('prefers the log slot and keeps it when the movement lane changes', async () => {
    const app = document.createElement('div');
    app.className = 'app-container';
    app.innerHTML = '<div class="command-tree-movement-map-slot"></div><div class="mobile-log-map-slot"></div>';
    document.body.appendChild(app);
    const { result } = renderHook(() => useMobileMovementMapSlot(true));
    await waitFor(() => expect(result.current).toBe(app.querySelector('.mobile-log-map-slot')));
    act(() => app.querySelector('.command-tree-movement-map-slot')?.remove());
    await waitFor(() => expect(result.current).toBe(app.querySelector('.mobile-log-map-slot')));
});
