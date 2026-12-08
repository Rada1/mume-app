// @vitest-environment jsdom
/** @file useSettingsStore.obsidianMode.test.ts — Obsidian Focus Mode defaults and theme coordination. */
import { afterEach, expect, it } from 'vitest';
import { useSettingsStore } from './useSettingsStore';

// --- Obsidian Focus Mode section ---
const original = useSettingsStore.getState();
afterEach(() => useSettingsStore.setState(original));

it('starts clean installs in vanilla Retro mode', () => {
    expect(original).toMatchObject({
        isObsidianMode: true,
        isRetroMode: true,
        retroColorPalette: 'black',
        retroStickyRoomName: false,
        retroVanillaEntityColors: true,
        retroUseEnhancedPrompt: false,
        retroKeepOnlyLatestPrompt: false,
        retroCompactRoomDetails: false,
        retroCompactCombatMessages: false,
        retroLargeRoomNames: false,
        retroPanelContainers: false,
        retroInlineButtonDottedUnderlines: false,
        retroShowResourceGains: false,
        retroEquipmentColors: false,
    });
});

it('keeps saved mode choices and legacy defaults', () => {
    const merge = useSettingsStore.persist.getOptions().merge;
    expect(merge?.({ isRetroMode: false, isObsidianMode: false, retroPanelContainers: true }, original))
        .toMatchObject({ isRetroMode: false, isObsidianMode: false, retroPanelContainers: true });
    expect(merge?.({ theme: 'dark' }, original))
        .toMatchObject({ isRetroMode: false, isObsidianMode: false, retroVanillaEntityColors: false });
});

it('switches from light to dark when enabled, and clears when switching to light', () => {

    useSettingsStore.setState({ theme: 'light', isObsidianMode: false, mapBrightness: 100, mapBrightnessDark: 50, mapBrightnessLight: 100 });
    useSettingsStore.getState().setIsObsidianMode(true);
    expect(useSettingsStore.getState().isObsidianMode).toBe(true);
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(useSettingsStore.getState().mapBrightness).toBe(50);

    useSettingsStore.getState().setTheme('light');
    expect(useSettingsStore.getState().isObsidianMode).toBe(false);
    expect(useSettingsStore.getState().theme).toBe('light');

    expect(useSettingsStore.getState().keepOnlyLatestPrompt).toBe(false);
    useSettingsStore.getState().setKeepOnlyLatestPrompt(true);
    expect(useSettingsStore.getState().keepOnlyLatestPrompt).toBe(true);
});

it('persists the chosen Retro palette independently and defaults old settings to black', () => {
    const merge = useSettingsStore.persist.getOptions().merge;
    expect(merge?.({ isRetroMode: true }, original)?.retroColorPalette).toBe('black');
    expect(merge?.({ retroColorPalette: 'invalid' }, original)?.retroColorPalette).toBe('black');
    useSettingsStore.getState().setRetroColorPalette('parchment');
    useSettingsStore.getState().setIsRetroMode(false);
    useSettingsStore.getState().setIsRetroMode(true);
    expect(useSettingsStore.getState().retroColorPalette).toBe('parchment');
    expect(merge?.({ retroColorPalette: 'slate' }, original)?.retroColorPalette).toBe('slate');
});

it('migrates the previous Ally default to Retro blue without losing custom colors', async () => {
    expect(original.playerColor).toBe('#6cb4de');
    const migrate = useSettingsStore.persist.getOptions().migrate!;
    const migrated = await migrate({ playerColor: '#55b054', categoryOverrides: [
        { id: 'cat-ally', kind: 'ally', color: '#55b054' },
        { id: 'cat-ally-remote', kind: 'ally', color: '#aabbcc' },
    ] }, 45);
    expect(migrated).toMatchObject({ playerColor: '#6cb4de', categoryOverrides: [
        { id: 'cat-ally', color: '#6cb4de' },
        { id: 'cat-ally-remote', color: '#aabbcc' },
    ] });
});
it('keeps sticky room details opt-in and persists the toggle', () => {
    const merge = useSettingsStore.persist.getOptions().merge;
    expect(merge?.({ isRetroMode: true }, original)?.retroStickyRoomName).toBe(false);
    useSettingsStore.getState().setRetroStickyRoomName(true);
    expect(useSettingsStore.getState().retroStickyRoomName).toBe(true);
    expect(merge?.({ retroStickyRoomName: true }, original)?.retroStickyRoomName).toBe(true);
});
