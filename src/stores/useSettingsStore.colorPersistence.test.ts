// @vitest-environment jsdom
/** @file useSettingsStore.colorPersistence.test.ts — Inline appearance survives a settings reload. */
import { afterEach, expect, it } from 'vitest';
import { useSettingsStore } from './useSettingsStore';

// --- Settings rehydration ---
const original = useSettingsStore.getState();
afterEach(() => { useSettingsStore.setState(original); localStorage.clear(); });

it('restores entity colors, category overrides, typography and unrelated settings', async () => {
    useSettingsStore.getState().setNpcColor('#123456');
    useSettingsStore.getState().setCategoryOverrides([{ id: 'cat-room-object', kind: 'object', color: '#abcdef', bold: true }]);
    useSettingsStore.getState().setRetroVanillaEntityColors(false);
    const saved = localStorage.getItem('mume-settings-storage');
    expect(saved).toBeTruthy();
    useSettingsStore.setState({ npcColor: '#ffffff', categoryOverrides: [], inlineCategories: [], retroVanillaEntityColors: true });
    localStorage.setItem('mume-settings-storage', saved!);
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().npcColor).toBe('#123456');
    expect(useSettingsStore.getState().categoryOverrides).toMatchObject([{ id: 'cat-room-object', color: '#abcdef', bold: true }]);
    expect(useSettingsStore.getState().inlineCategories).toMatchObject([{ id: 'cat-room-object', color: '#abcdef', bold: true }]);
    expect(useSettingsStore.getState().retroVanillaEntityColors).toBe(false);
});
