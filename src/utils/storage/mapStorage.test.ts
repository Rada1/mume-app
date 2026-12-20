// @vitest-environment jsdom
/** @file mapStorage.test.ts — Preserve legacy room data while freeing browser storage. */
import { afterEach, expect, it, vi } from 'vitest';
import { migrateLegacyMapSnapshot } from './mapStorage';

// --- Transactional migration ---
afterEach(() => localStorage.clear());
it('removes the legacy copy only after the database copy is verified', async () => {
    localStorage.setItem('mume_mapper_data_test', 'original');
    let saved: string | null = null;
    await migrateLegacyMapSnapshot(localStorage, 'mume_mapper_data_test', async () => saved, async (_key, value) => { saved = value; });
    expect(saved).toBe('original');
    expect(localStorage.getItem('mume_mapper_data_test')).toBeNull();
});
it('keeps local data if the database already has a copy, the write fails, or the source changes', async () => {
    const key = 'mume_mapper_data_test';
    localStorage.setItem(key, 'original');
    const write = vi.fn();
    await migrateLegacyMapSnapshot(localStorage, key, async () => 'existing', write);
    expect(write).not.toHaveBeenCalled();
    await expect(migrateLegacyMapSnapshot(localStorage, key, async () => null, async () => { throw new Error('full'); })).rejects.toThrow('full');
    let saved: string | null = null;
    await migrateLegacyMapSnapshot(localStorage, key, async () => saved, async (_key, value) => { saved = value; localStorage.setItem(key, 'newer'); });
    expect(localStorage.getItem(key)).toBe('newer');
    expect(saved).toBe('original');
});
