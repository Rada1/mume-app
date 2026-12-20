// @vitest-environment jsdom
/** @file useLookMapRecenter.test.tsx — Recenter only for player room-look commands. */
import { renderHook, act } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLookMapRecenter } from './useLookMapRecenter';

// --- Logic Section ---
it('recenters for a sent look and its abbreviations, excluding targeted or automatic looks', () => {
    const recenter = vi.fn();
    const { unmount } = renderHook(() => useLookMapRecenter(recenter));
    const send = (cmd: string, options: { silent?: boolean; isSystem?: boolean } = {}) => act(() => window.dispatchEvent(new CustomEvent('mume-command-sent', { detail: { cmd, ...options } })));
    send('look'); send(' L '); send('lo'); send('loo');
    expect(recenter).toHaveBeenCalledTimes(4);
    send('look orc'); send('look in chest'); send('examine'); send('look', { silent: true }); send('look', { isSystem: true });
    expect(recenter).toHaveBeenCalledTimes(4);
    unmount(); send('look'); expect(recenter).toHaveBeenCalledTimes(4);
});
