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
        retroLargeInlineElements: false,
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

it('migrates previous entity defaults to the updated defaults without losing custom colors', async () => {
    expect(original.playerColor).toBe('#2eb2ff');
    expect(original.enemyColor).toBe('#f35353');
    expect(original.neutralColor).toBe('#61c290');
    expect(original.npcColor).toBe('#f1f2a6');
    expect(original.objectColor).toBe('#d3b8a1');
    expect(original.roomColor).toBe('#37ff00');
    expect(original.categoryOverrides).toEqual([{ id: 'cat-container-item', kind: 'object', color: '#ffffff' }]);
    const migrate = useSettingsStore.persist.getOptions().migrate!;
    const migrated = await migrate({
        playerColor: '#6cb4de',
        objectColor: '#ffffff',
        roomColor: '#5ec975',
        categoryOverrides: [
            { id: 'cat-ally', kind: 'ally', color: '#6cb4de' },
            { id: 'cat-ally-remote', kind: 'ally', color: '#aabbcc' },
        ],
    }, 46);
    expect(migrated).toMatchObject({
        playerColor: '#2eb2ff',
        objectColor: '#d3b8a1',
        roomColor: '#37ff00',
        categoryOverrides: [
            { id: 'cat-ally', color: '#2eb2ff' },
            { id: 'cat-ally-remote', color: '#aabbcc' },
            { id: 'cat-container-item', kind: 'object', color: '#ffffff' },
        ],
    });
});
it('keeps sticky room details opt-in and persists the toggle', () => {
    const merge = useSettingsStore.persist.getOptions().merge;
    expect(merge?.({ isRetroMode: true }, original)?.retroStickyRoomName).toBe(false);
    useSettingsStore.getState().setRetroStickyRoomName(true);
    expect(useSettingsStore.getState().retroStickyRoomName).toBe(true);
    expect(merge?.({ retroStickyRoomName: true }, original)?.retroStickyRoomName).toBe(true);
});

it('persists large room names and large inline elements independently with legacy fallback', () => {
    const merge = useSettingsStore.persist.getOptions().merge;
    expect(merge?.({ isRetroMode: true, retroLargeRoomNames: true }, original))
        .toMatchObject({ retroLargeRoomNames: true, retroLargeInlineElements: true });
    expect(merge?.({ isRetroMode: true, retroLargeRoomNames: true, retroLargeInlineElements: false }, original))
        .toMatchObject({ retroLargeRoomNames: true, retroLargeInlineElements: false });
    useSettingsStore.getState().setRetroLargeRoomNames(true);
    useSettingsStore.getState().setRetroLargeInlineElements(false);
    expect(useSettingsStore.getState().retroLargeRoomNames).toBe(true);
    expect(useSettingsStore.getState().retroLargeInlineElements).toBe(false);
});
