// @vitest-environment jsdom
/** @file safeStorage.recovery.test.ts — Retry the latest settings when map migration frees quota. */
import { afterEach, expect, it, vi } from 'vitest';

const { migrate } = vi.hoisted(() => ({ migrate: vi.fn() }));
vi.mock('../utils/storage/mapStorage', () => ({ migrateMapSnapshots: migrate }));
import { safeStateStorage } from './safeStorage';

// --- Quota recovery ---
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });
it('retries the latest pending settings and button values once migration succeeds', async () => {
    let finish: () => void = () => {};
    migrate.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    vi.stubGlobal('indexedDB', {});
    const nativeSet = Storage.prototype.setItem;
    let full = true;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
        if (full) throw new DOMException('full', 'QuotaExceededError');
        nativeSet.call(this, key, value);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    safeStateStorage.setItem('mume-settings-storage', 'old');
    safeStateStorage.setItem('mume-settings-storage', 'latest');
    safeStateStorage.setItem('mud-buttons', 'buttons');
    expect(migrate).toHaveBeenCalledTimes(1);
    full = false;
    finish();
    await vi.waitFor(() => expect(localStorage.getItem('mume-settings-storage')).toBe('latest'));
    expect(localStorage.getItem('mud-buttons')).toBe('buttons');
});
