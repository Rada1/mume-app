import { safeJsonStorage } from './safeStorage';
/**
 * @file useSettingsStore.ts
 * @description Persistent user settings store for the MUME client.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useActiveDockedPanelStore } from './useActiveDockedPanelStore';
import { UiMode, TeleportTarget, InlineCategoryConfig, ZoneMusicMapping, CategoryOverride, CustomTraitConfig } from '../types';
import { COLOR_ALLY, COLOR_ENEMY, COLOR_NEUTRAL, COLOR_NPC, COLOR_OBJ, COLOR_ROOM, canonicalizeCategoryId } from '../utils/categorizationUtils';
import { getKindForCategory, getTraitConfig, toCategoryId, toTraitId } from '../utils/inlineActionModel';
import { DEFAULT_URL } from '../constants';
import type { MapBackgroundVisualAdjustments, MapTileVisualAdjustments } from '../components/Mapper/mapperTypes';
import { ZONE_FILTERS } from '../components/Mapper/zoneFilters';
import type { ZoneFilterConfig, ZoneVisualConfig } from '../components/Mapper/zoneFilters';
import { DEFAULT_TERRAIN_COLORS, ROAD_COLOR_LIGHT, PATH_COLOR_LIGHT } from '../components/Mapper/mapperUtils';
import type { ZoneBackgroundPosition } from '../types';
import type { MapTileset } from '../components/Mapper/performance/protocol';

// Immersion mode defaults on for desktop-sized viewports. Mirrors the helper in
// useUIStore (kept local to avoid a store-to-store import cycle).
const isDesktopViewport = () => typeof window !== 'undefined' && window.innerWidth >= 1024;

export const DEFAULT_MAP_TILE_VISUALS: MapTileVisualAdjustments = {
    terrainColors: {
        Forest: '#334e2d',
        City: '#393532',
        Building: '#5b5852',
        Field: '#334e2d',
        Hills: '#334e2d',
        Water: '#182b3a',
        Rapids: '#30484f',
        Shallows: '#494e0e',
        Cavern: '#686e8d',
        Tunnel: '#686e8d',
        Brush: '#334e2d',
        Road: '#334e2d',
        Mountains: '#334e2d',
        Grasslands: '#53744e',
    },
    wallColor: '#3a3c42',
    doorColor: '#ffcc00',
    roadColorDark: '#402e26',
    roadColorLight: ROAD_COLOR_LIGHT,
    pathColorDark: '#492f27',
    pathColorLight: PATH_COLOR_LIGHT,
};

export const DEFAULT_MAP_BACKGROUND_VISUALS: MapBackgroundVisualAdjustments = {
    opacity: 1,
    brightness: 0.6,
    blur: 3,
    zoom: 1,
    saturation: 1,
    grayscale: 0.7,
    contrast: 1,
    hue: 0,
    blurMin: 2,
    blurMax: 30,
    blurScale: 16,
    tintColor: '#1091a5',
    tintOpacity: 0.46,
};

const DEFAULT_FONT_FAMILY = 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace';
const LEGACY_DEFAULT_FONT_FAMILY = "'Roboto Mono', monospace";

export type RetroColorPalette = 'black' | 'parchment' | 'slate';

interface SettingsState {
    connectionUrl: string;
    autoConnect: boolean;
    loginName: string;
    loginPassword?: string;
    rememberLogin: boolean;
    theme: 'dark' | 'light';
    isObsidianMode: boolean;
    isRetroMode: boolean;
    retroColorPalette: RetroColorPalette;
    retroUseEnhancedPrompt: boolean;
    retroKeepOnlyLatestPrompt: boolean;
    retroCompactRoomDetails: boolean;
    retroCollapseRoomDescriptions: boolean;
    retroCollapseCombatDetails: boolean;
    retroCompactCombatMessages: boolean;
    retroLargeRoomNames: boolean;
    retroLargeInlineElements: boolean;
    retroStickyRoomName: boolean;
    retroPanelContainers: boolean;
    retroShowCharacterStatus: boolean;
    retroInlineButtonDottedUnderlines: boolean;
    retroShowResourceGains: boolean;
    retroEquipmentColors: boolean;
    retroVanillaEntityColors: boolean;
    messageColorOverrides: Record<string, string>;
    largeEventLines: Record<string, boolean>;
    normalLogOpacity: number;
    combatActionColorOnly: boolean;
    combatWordEmphasis: boolean;
    neutralCommText: boolean;
    retroMatchCombatEntityColor: boolean;
    retroMobileTerminalDeck: boolean;
    isMumeTwoMode: boolean;
    setIsMumeTwoMode: (enabled: boolean) => void;
    drawerZoom: number;
    isImmersionMode: boolean;
    isEdgeLightingEnabled: boolean;
    isReadabilityMode: boolean;
    hasCustomReadabilityMode: boolean;
    isImmersionWeatherEffectsEnabled: boolean;
    /** Legacy parent toggle retained for settings hydration compatibility. */
    isImmersionAmbientLightingEnabled: boolean;
    isImmersionTerrainGlowEnabled: boolean;
    isImmersionZoneAuraEnabled: boolean;
    isImmersionEmbersEnabled: boolean;
    immersionZoneAuraColorStrength: number;
    immersionZoneAuraDarkness: number;
    immersionEmberCount: number;
    showImmersionBackgroundImage: boolean;
    useImmersionBackgroundSidePanel: boolean;
    isImmersionTextAnimationsEnabled: boolean;
    isClassicMode: boolean;
    isPerformanceMode: boolean;
    useTacticalPanelBlur: boolean;
    hasCustomTacticalPanelBlur: boolean;
    keepScreenAwake: boolean;
    screenWakeLockStatus: 'disabled' | 'active' | 'paused' | 'insecure-context' | 'unsupported' | 'unavailable';
    accentColor: string;
    bgImage: string | null;
    bgImageBottom: string | null;
    fontFamily: string;
    uiMode: UiMode;
    isHighlighterEnabled: boolean;
    objectColor: string;
    playerColor: string;
    npcColor: string;
    enemyColor: string;
    neutralColor: string;
    targetColor: string;
    roomNameMatchesMap: boolean;
    exitColorMatchesMap: boolean;
    roomColor: string;
    disableSmoothScroll: boolean;
    isTimestampEnabled: boolean;
    keepOnlyLatestPrompt: boolean;
    useEnhancedPrompt: boolean;
    collapseRoomDescriptions: boolean;
    exitsBeforeRoomContents: boolean;
    collapseCombatDetails: boolean;
    keepLogTextOnOneLine: boolean;
    oneHandedMode: boolean;
    mobileSlimMode: boolean;
    showDebugEchoes: boolean;
    showLegacyButtons: boolean;
    showDeveloperTools: boolean;
    showSpectatePromptInLog: boolean;
    enableTellSpectateControl: boolean;
    useMobileAccountPanels: boolean;
    showChatWindow: boolean;
    showGroupPanel: boolean;
    showCommandSuggestions: boolean;
    showControls: boolean;
    showOrganicTerrain: boolean;
    hidePrompt: boolean;
    showBlockHeaders: boolean;
    isSoundEnabled: boolean;
    isDiscordEnabled: boolean;
    isNewbieMode: boolean;
    autoSaveSessions: boolean;
    autoLootValuables: boolean;
    soundTriggers: import('../types').SoundTrigger[];
    teleportTargets: TeleportTarget[];
    teleportTargetsByCharacter: Record<string, TeleportTarget[]>;
    currentCharacter: string | null;
    categoryOverrides: CategoryOverride[];
    customTraits: CustomTraitConfig[];
    inlineCategories: InlineCategoryConfig[];
    favorites: string[];
    zoneMusic: ZoneMusicMapping[];
    masterVolume: number;
    sfxVolume: number;
    uiVolume: number;
    musicVolume: number;
    pvpMusicEnabled: boolean;
    pvpMusicVolume: number;
    drumVolume: number;
    allowMapPersistence: boolean;
    unveilMap: boolean;
    zoneFocusGrayscale: boolean;
    showMapperToolbar: boolean;
    isTextRevealEnabled: boolean;
    showBackgroundImage: boolean;
    showTerrainTiles: boolean;
    useLegacyMapArt: boolean;
    hideMapHeaderFooter: boolean;
    showMapSwipeDirectionLetters: boolean;
    mapDrawerOpacity: number;
    mapBrightness: number;
    mapBrightnessDark: number;
    mapBrightnessLight: number;
    mapTileset: MapTileset;
    seasonalMapTiles: boolean;
    characterDrawerOpacity: number;
    bottomBarOpacity: number;
    mapTileVisuals: MapTileVisualAdjustments;
    mapBackgroundVisuals: MapBackgroundVisualAdjustments;
    zoneFilters: Record<string, ZoneFilterConfig>;
    zoneBackgroundPositions: Record<string, ZoneBackgroundPosition>;
    customSoundEffects: Record<string, string>;
    setCustomSoundEffect: (key: string, url: string) => void;
    removeCustomSoundEffect: (key: string) => void;
    setConnectionUrl: (val: string) => void;
    setLoginName: (val: string) => void;
    setLoginPassword: (val: string) => void;
    setRememberLogin: (val: boolean) => void;
    setAutoConnect: (val: boolean) => void;
    setTheme: (val: 'dark' | 'light') => void;
    setIsObsidianMode: (val: boolean) => void;
    setIsRetroMode: (val: boolean) => void;
    setRetroColorPalette: (val: RetroColorPalette) => void;
    setRetroUseEnhancedPrompt: (val: boolean) => void;
    setRetroKeepOnlyLatestPrompt: (val: boolean) => void;
    setRetroCompactRoomDetails: (val: boolean) => void;
    setRetroCollapseRoomDescriptions: (val: boolean) => void;
    setRetroCollapseCombatDetails: (val: boolean) => void;
    setRetroCompactCombatMessages: (val: boolean) => void;
    setRetroLargeRoomNames: (val: boolean) => void;
    setRetroLargeInlineElements: (val: boolean) => void;
    setRetroStickyRoomName: (val: boolean) => void;
    setRetroPanelContainers: (val: boolean) => void;
    setRetroShowCharacterStatus: (val: boolean) => void;
    setRetroInlineButtonDottedUnderlines: (val: boolean) => void;
    setRetroShowResourceGains: (val: boolean) => void;
    setRetroEquipmentColors: (val: boolean) => void;
    setRetroVanillaEntityColors: (val: boolean) => void;
    setMessageColorOverride: (key: string, color: string | null) => void;
    setLargeEventLine: (key: string, enabled: boolean) => void;
    setNormalLogOpacity: (value: number) => void;
    setCombatActionColorOnly: (val: boolean) => void;
    setCombatWordEmphasis: (val: boolean) => void;
    setNeutralCommText: (val: boolean) => void;
    setRetroMatchCombatEntityColor: (val: boolean) => void;
    setRetroMobileTerminalDeck: (val: boolean) => void;
    setDrawerZoom: (val: number) => void;
    setIsImmersionMode: (val: boolean) => void;
    setIsEdgeLightingEnabled: (val: boolean) => void;
    setIsReadabilityMode: (val: boolean) => void;
    setDefaultReadabilityMode: (val: boolean) => void;
    setIsImmersionWeatherEffectsEnabled: (val: boolean) => void;
    setIsImmersionAmbientLightingEnabled: (val: boolean) => void;
    setIsImmersionTerrainGlowEnabled: (val: boolean) => void;
    setIsImmersionZoneAuraEnabled: (val: boolean) => void;
    setIsImmersionEmbersEnabled: (val: boolean) => void;
    setImmersionZoneAuraColorStrength: (val: number) => void;
    setImmersionZoneAuraDarkness: (val: number) => void;
    setImmersionEmberCount: (val: number) => void;
    setShowImmersionBackgroundImage: (val: boolean) => void;
    setUseImmersionBackgroundSidePanel: (val: boolean) => void;
    setIsImmersionTextAnimationsEnabled: (val: boolean) => void;
    setIsClassicMode: (val: boolean) => void;
    setIsPerformanceMode: (val: boolean) => void;
    setKeepScreenAwake: (val: boolean) => void;
    setScreenWakeLockStatus: (val: SettingsState['screenWakeLockStatus']) => void;
    setAccentColor: (val: string) => void;
    setBgImage: (val: string | null) => void;
    setBgImageBottom: (val: string | null) => void;
    setFontFamily: (val: string) => void;
    setCharacterDrawerOpacity: (val: number) => void;
    setBottomBarOpacity: (val: number) => void;
    setUiMode: (val: UiMode) => void;
    setIsHighlighterEnabled: (val: boolean) => void;
    setDisableSmoothScroll: (val: boolean) => void;
    setObjectColor: (val: string) => void;
    setPlayerColor: (val: string) => void;
    setNpcColor: (val: string) => void;
    setEnemyColor: (val: string) => void;
    setNeutralColor: (val: string) => void;
    setTargetColor: (val: string) => void;
    setRoomNameMatchesMap: (val: boolean) => void;
    setExitColorMatchesMap: (val: boolean) => void;
    setRoomColor: (val: string) => void;
    setIsTimestampEnabled: (val: boolean) => void;
    setKeepOnlyLatestPrompt: (val: boolean) => void;
    setUseEnhancedPrompt: (val: boolean) => void;
    setCollapseRoomDescriptions: (val: boolean) => void;
    setExitsBeforeRoomContents: (val: boolean) => void;
    setCollapseCombatDetails: (val: boolean) => void;
    setKeepLogTextOnOneLine: (val: boolean) => void;
    setOneHandedMode: (val: boolean) => void;
    setMobileSlimMode: (val: boolean) => void;
    setShowDebugEchoes: (val: boolean) => void;
    setShowLegacyButtons: (val: boolean) => void;
    setShowDeveloperTools: (val: boolean) => void;
    setShowSpectatePromptInLog: (val: boolean) => void;
    setEnableTellSpectateControl: (val: boolean) => void;
    setUseMobileAccountPanels: (val: boolean) => void;
    setShowChatWindow: (val: boolean) => void;
    setShowGroupPanel: (val: boolean) => void;
    setShowCommandSuggestions: (val: boolean) => void;
    setShowControls: (val: boolean) => void;
    setShowOrganicTerrain: (val: boolean) => void;
    setHidePrompt: (val: boolean) => void;
    setShowBlockHeaders: (val: boolean) => void;
    setIsSoundEnabled: (val: boolean) => void;
    setIsDiscordEnabled: (val: boolean) => void;
    setIsNewbieMode: (val: boolean) => void;
    setAutoSaveSessions: (val: boolean) => void;
    setAutoLootValuables: (val: boolean) => void;
    setSoundTriggers: (val: import('../types').SoundTrigger[]) => void;
    setTeleportTargets: (val: TeleportTarget[] | ((prev: TeleportTarget[]) => TeleportTarget[])) => void;
    setCurrentCharacter: (name: string | null) => void;
    setCategoryOverrides: (val: CategoryOverride[] | ((prev: CategoryOverride[]) => CategoryOverride[])) => void;
    setCustomTraits: (val: CustomTraitConfig[] | ((prev: CustomTraitConfig[]) => CustomTraitConfig[])) => void;
    setInlineCategories: (val: InlineCategoryConfig[] | ((prev: InlineCategoryConfig[]) => InlineCategoryConfig[])) => void;
    setFavorites: (val: string[] | ((prev: string[]) => string[])) => void;
    setZoneMusic: (val: ZoneMusicMapping[]) => void;
    setMasterVolume: (val: number) => void;
    setPvpMusicEnabled: (val: boolean) => void;
    setPvpMusicVolume: (val: number) => void;
    setSfxVolume: (val: number) => void;
    setUiVolume: (val: number) => void;
    setMusicVolume: (val: number) => void;
    setDrumVolume: (val: number) => void;
    setAllowMapPersistence: (val: boolean) => void;
    setUnveilMap: (val: boolean) => void;
    setZoneFocusGrayscale: (val: boolean) => void;
    setShowMapperToolbar: (val: boolean) => void;
    setIsTextRevealEnabled: (val: boolean) => void;
    setShowBackgroundImage: (val: boolean) => void;
    setShowTerrainTiles: (val: boolean) => void;
    setUseLegacyMapArt: (val: boolean) => void;
    setHideMapHeaderFooter: (val: boolean) => void;
    setShowMapSwipeDirectionLetters: (val: boolean) => void;
    setMapDrawerOpacity: (val: number) => void;
    setMapBrightness: (val: number) => void;
    setMapTileset: (val: MapTileset) => void;
    setSeasonalMapTiles: (val: boolean) => void;
    setMapTileVisuals: (val: Partial<MapTileVisualAdjustments>) => void;
    setMapBackgroundVisuals: (val: Partial<MapBackgroundVisualAdjustments>) => void;
    resetMapVisuals: () => void;
    setZoneBackgroundPosition: (zone: string, position: ZoneBackgroundPosition) => void;
    setZoneFilter: (zone: string, isDarkMode: boolean, theme: Partial<ZoneVisualConfig>) => void;
    resetZoneFilters: () => void;
}

interface InlineActionBuckets {
    categoryOverrides: CategoryOverride[];
    customTraits: CustomTraitConfig[];
}

const normalizeCustomTrait = (trait: CustomTraitConfig): CustomTraitConfig => {
    if ((toTraitId(trait.id) || trait.id) !== 'trait-container' || !Array.isArray(trait.buttonIds)) return trait;
    const buttonIds = trait.buttonIds.filter(buttonId => buttonId !== 'btn-container-get-all');
    return buttonIds.length === trait.buttonIds.length ? trait : { ...trait, buttonIds };
};

const normalizeCustomTraits = (traits: CustomTraitConfig[] = []): CustomTraitConfig[] => (
    traits.map(normalizeCustomTrait)
);

const splitInlineActionConfigs = (configs: InlineCategoryConfig[] = []): InlineActionBuckets => {
    const categoryOverrides: CategoryOverride[] = [];
    const customTraits: CustomTraitConfig[] = [];

    configs.forEach(config => {
        if (!config || typeof config !== 'object' || !config.id) return;
        const categoryId = toCategoryId(config.id);
        const traitId = toTraitId(config.id);
        const defaultTraitIds = Array.isArray(config.defaultTraitIds)
            ? config.defaultTraitIds.map(id => toTraitId(id) || id)
            : undefined;

        if (categoryId || defaultTraitIds || (!!config.color && !traitId && !config.id.startsWith('trait-'))) {
            categoryOverrides.push({
                id: categoryId || config.id,
                kind: config.kind,
                color: config.color,
                bold: config.bold,
                italic: config.italic,
                defaultTraitIds
            });
            return;
        }

        customTraits.push({
            id: traitId || (config.id.startsWith('trait-') ? config.id : `trait-${config.id.replace(/^inline-/, '')}`),
            kind: config.kind || 'object',
            keywords: config.keywords || [],
            excludedKeywords: config.excludedKeywords || [],
            buttonIds: (config as InlineCategoryConfig & { buttonIds?: string[] }).buttonIds
        });
    });

    return {
        categoryOverrides: dedupeById(categoryOverrides),
        customTraits: dedupeById(normalizeCustomTraits(customTraits))
    };
};

const combineInlineActionConfigs = (
    categoryOverrides: CategoryOverride[] = [],
    customTraits: CustomTraitConfig[] = []
): InlineCategoryConfig[] => [
    ...categoryOverrides.map(override => ({
        id: toCategoryId(override.id) || override.id,
        kind: override.kind || getKindForCategory(override.id) || 'object',
        keywords: [],
        color: override.color,
        bold: override.bold,
        italic: override.italic,
        defaultTraitIds: override.defaultTraitIds
    })),
    ...customTraits.map(trait => ({
        id: toTraitId(trait.id) || trait.id,
        kind: trait.kind || getTraitConfig(trait.id)?.kind || 'object',
        keywords: trait.keywords || [],
        excludedKeywords: trait.excludedKeywords || [],
        buttonIds: trait.buttonIds
    }))
];

const dedupeById = <T extends { id: string }>(items: T[]): T[] => {
    const byId = new Map<string, T>();
    items.forEach(item => byId.set(item.id, item));
    return Array.from(byId.values());
};

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            // Default Values
            connectionUrl: DEFAULT_URL,
            autoConnect: true,
            loginName: '',
            loginPassword: '',
            rememberLogin: true,
            
            theme: 'dark',
            isObsidianMode: true,
            isRetroMode: true,
            retroColorPalette: 'black',
            retroUseEnhancedPrompt: false,
            retroKeepOnlyLatestPrompt: true,
            retroCompactRoomDetails: false,
            retroCollapseRoomDescriptions: false,
            retroCollapseCombatDetails: false,
            retroCompactCombatMessages: false,
            retroLargeRoomNames: true,
            retroLargeInlineElements: false,
            retroStickyRoomName: false,
            retroPanelContainers: false,
            retroShowCharacterStatus: true,
            retroInlineButtonDottedUnderlines: false,
            retroShowResourceGains: true,
            retroEquipmentColors: true,
            retroVanillaEntityColors: false,
            messageColorOverrides: {
                cc: '#a90aff',
                healing: '#4ade80',
                buffs: '#7abfff',
                door: '#fb923c',
            },
            largeEventLines: {},
            normalLogOpacity: 100,
            combatActionColorOnly: false,
            combatWordEmphasis: false,
            neutralCommText: false,
            retroMatchCombatEntityColor: true,
            retroMobileTerminalDeck: true,
            isMumeTwoMode: false,
            setIsMumeTwoMode: (isMumeTwoMode) => set({ isMumeTwoMode }),
            drawerZoom: 1.0,
            isImmersionMode: false,
            isEdgeLightingEnabled: true,
            isReadabilityMode: !isDesktopViewport(),
            hasCustomReadabilityMode: false,
            isImmersionWeatherEffectsEnabled: false,
            isImmersionAmbientLightingEnabled: false,
            isImmersionTerrainGlowEnabled: false,
            isImmersionZoneAuraEnabled: false,
            isImmersionEmbersEnabled: false,
            immersionZoneAuraColorStrength: 0.35,
            immersionZoneAuraDarkness: 0.85,
            immersionEmberCount: 24,
            showImmersionBackgroundImage: true,
            useImmersionBackgroundSidePanel: false,
            isImmersionTextAnimationsEnabled: false,
            isClassicMode: false,
            isPerformanceMode: false,
            useTacticalPanelBlur: false,
            hasCustomTacticalPanelBlur: false,
            keepScreenAwake: false,
            screenWakeLockStatus: 'disabled',
            accentColor: '#d4aa00',
            bgImage: null,
            bgImageBottom: null,
            fontFamily: DEFAULT_FONT_FAMILY,
            uiMode: 'auto',
            isHighlighterEnabled: true,
            objectColor: COLOR_OBJ,
            playerColor: COLOR_ALLY,
            npcColor: COLOR_NPC,
            enemyColor: COLOR_ENEMY,
            neutralColor: COLOR_NEUTRAL,
            targetColor: '#facc15',
            roomNameMatchesMap: false,
            exitColorMatchesMap: false,
            roomColor: COLOR_ROOM,
            
            disableSmoothScroll: false,
            isTimestampEnabled: false,
            keepOnlyLatestPrompt: false,
            useEnhancedPrompt: true,
            collapseRoomDescriptions: false,
            exitsBeforeRoomContents: true,
            collapseCombatDetails: false,
            keepLogTextOnOneLine: false,
            oneHandedMode: false,
            mobileSlimMode: false,
            showDebugEchoes: false,
            showLegacyButtons: false,
            showDeveloperTools: false,
            showSpectatePromptInLog: true,
            enableTellSpectateControl: false,
            useMobileAccountPanels: true,
            showChatWindow: false,
            showGroupPanel: false,
            showCommandSuggestions: true,
            showControls: true,
            showOrganicTerrain: true,
            hidePrompt: false,
            showBlockHeaders: false,
            
            isSoundEnabled: true,
            isDiscordEnabled: true,
            isNewbieMode: false,
            autoSaveSessions: true,
            autoLootValuables: false,
            soundTriggers: [],
            teleportTargets: [],
            teleportTargetsByCharacter: {},
            currentCharacter: null,
            categoryOverrides: [{ id: 'cat-container-item', kind: 'object', color: '#ffffff' }],
            customTraits: [],
            inlineCategories: [],
            favorites: [],
            zoneMusic: [],
            masterVolume: 1.0,
            sfxVolume: 0.3,
            uiVolume: 0.2,
            musicVolume: 0.1,
            pvpMusicEnabled: true,
            pvpMusicVolume: 0.5,
            drumVolume: 0.65,
            customSoundEffects: {},

            allowMapPersistence: true,
            unveilMap: false,
            zoneFocusGrayscale: false,
            showMapperToolbar: false,
            isTextRevealEnabled: false,
            showBackgroundImage: true,
            showTerrainTiles: true,
            useLegacyMapArt: true,
            hideMapHeaderFooter: false,
            showMapSwipeDirectionLetters: true,
            mapDrawerOpacity: 1.0,
            mapBrightness: 100,
            mapBrightnessDark: 100,
            mapBrightnessLight: 100,
            mapTileset: 'retro',
            seasonalMapTiles: true,
            characterDrawerOpacity: 1.0,
            bottomBarOpacity: 1.0,
            mapTileVisuals: DEFAULT_MAP_TILE_VISUALS,
            mapBackgroundVisuals: DEFAULT_MAP_BACKGROUND_VISUALS,
            zoneFilters: ZONE_FILTERS,
            zoneBackgroundPositions: {},

            // Setters
            setCustomSoundEffect: (key, url) => set((state) => ({
                customSoundEffects: { ...state.customSoundEffects, [key]: url }
            })),
            removeCustomSoundEffect: (key) => set((state) => {
                const next = { ...state.customSoundEffects };
                delete next[key];
                return { customSoundEffects: next };
            }),
            setConnectionUrl: (connectionUrl) => set({ connectionUrl }),
            setLoginName: (loginName) => set({ loginName }),
            setLoginPassword: (loginPassword) => set({ loginPassword }),
            setRememberLogin: (rememberLogin) => set({ rememberLogin }),
            setAutoConnect: (autoConnect) => set({ autoConnect }),
            setTheme: (theme) => set(state => ({ theme,
                ...(theme === 'light' ? { isObsidianMode: false, isRetroMode: false } : {}),
                mapBrightness: theme === 'light' ? state.mapBrightnessLight : state.mapBrightnessDark })),
            setIsObsidianMode: (isObsidianMode) => set(state => ({
                isObsidianMode,
                isRetroMode: false,
                ...(isObsidianMode && state.theme === 'light'
                    ? { theme: 'dark' as const, mapBrightness: state.mapBrightnessDark }
                    : {})
            })),
            setIsRetroMode: (isRetroMode) => set(state => ({
                isRetroMode,
                isObsidianMode: isRetroMode,
                ...(isRetroMode && state.theme === 'light' ? { theme: 'dark' as const, mapBrightness: state.mapBrightnessDark } : {})
            })),
            setRetroColorPalette: (retroColorPalette) => set({ retroColorPalette }),
            setRetroUseEnhancedPrompt: (retroUseEnhancedPrompt) => set({ retroUseEnhancedPrompt }),
            setRetroKeepOnlyLatestPrompt: (retroKeepOnlyLatestPrompt) => set({ retroKeepOnlyLatestPrompt }),
            setRetroCompactRoomDetails: (retroCompactRoomDetails) => set({
                retroCompactRoomDetails,
                retroCollapseRoomDescriptions: retroCompactRoomDetails
            }),
            setRetroCollapseRoomDescriptions: (retroCollapseRoomDescriptions) => set({ retroCollapseRoomDescriptions }),
            setRetroCollapseCombatDetails: (retroCollapseCombatDetails) => set({ retroCollapseCombatDetails }),
            setRetroCompactCombatMessages: (retroCompactCombatMessages) => set({ retroCompactCombatMessages, retroCollapseCombatDetails: retroCompactCombatMessages }),
            setRetroLargeRoomNames: (retroLargeRoomNames) => set({ retroLargeRoomNames }),
            setRetroLargeInlineElements: (retroLargeInlineElements) => set({ retroLargeInlineElements }),
            setRetroStickyRoomName: (retroStickyRoomName) => set({ retroStickyRoomName }),
            setRetroPanelContainers: (retroPanelContainers) => set({ retroPanelContainers }),
            setRetroShowCharacterStatus: (retroShowCharacterStatus) => set({ retroShowCharacterStatus }),
            setRetroInlineButtonDottedUnderlines: (retroInlineButtonDottedUnderlines) => set({ retroInlineButtonDottedUnderlines }),
            setRetroShowResourceGains: (retroShowResourceGains) => set({ retroShowResourceGains }),
            setRetroEquipmentColors: (retroEquipmentColors) => set({ retroEquipmentColors }),
            setRetroVanillaEntityColors: (retroVanillaEntityColors) => set({ retroVanillaEntityColors }),
            setNormalLogOpacity: value => set({ normalLogOpacity: Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100 }),
            setMessageColorOverride: (key, color) => set(state => {
                const messageColorOverrides = { ...state.messageColorOverrides };
                if (color === null) delete messageColorOverrides[key];
                else messageColorOverrides[key] = color;
                return { messageColorOverrides };
            }),
            setLargeEventLine: (key, enabled) => set(state => ({ largeEventLines: { ...state.largeEventLines, [key]: enabled } })),
            setCombatActionColorOnly: (combatActionColorOnly) => set({ combatActionColorOnly }),
            setCombatWordEmphasis: (combatWordEmphasis) => set({ combatWordEmphasis }),
            setNeutralCommText: (neutralCommText) => set({ neutralCommText }),
            setRetroMatchCombatEntityColor: (retroMatchCombatEntityColor) => set({ retroMatchCombatEntityColor }),
            setRetroMobileTerminalDeck: (retroMobileTerminalDeck) => set({ retroMobileTerminalDeck }),
            setDrawerZoom: (drawerZoom) => set({ drawerZoom }),
            setIsImmersionMode: (isImmersionMode) => set({ isImmersionMode }),
            setIsEdgeLightingEnabled: (isEdgeLightingEnabled) => set({ isEdgeLightingEnabled }),
            setIsReadabilityMode: (isReadabilityMode) => set({ isReadabilityMode, hasCustomReadabilityMode: true }),
            setDefaultReadabilityMode: (isReadabilityMode) => set({ isReadabilityMode }),
            setIsImmersionWeatherEffectsEnabled: (isImmersionWeatherEffectsEnabled) => set({ isImmersionWeatherEffectsEnabled }),
            setIsImmersionAmbientLightingEnabled: (isImmersionAmbientLightingEnabled) => set({
                isImmersionAmbientLightingEnabled,
                isImmersionTerrainGlowEnabled: isImmersionAmbientLightingEnabled,
                isImmersionZoneAuraEnabled: isImmersionAmbientLightingEnabled,
                isImmersionEmbersEnabled: isImmersionAmbientLightingEnabled
            }),
            setIsImmersionTerrainGlowEnabled: (isImmersionTerrainGlowEnabled) => set({ isImmersionTerrainGlowEnabled }),
            setIsImmersionZoneAuraEnabled: (isImmersionZoneAuraEnabled) => set({ isImmersionZoneAuraEnabled }),
            setIsImmersionEmbersEnabled: (isImmersionEmbersEnabled) => set({ isImmersionEmbersEnabled }),
            setImmersionZoneAuraColorStrength: (immersionZoneAuraColorStrength) => set({ immersionZoneAuraColorStrength: Math.max(0, Math.min(0.5, immersionZoneAuraColorStrength)) }),
            setImmersionZoneAuraDarkness: (immersionZoneAuraDarkness) => set({ immersionZoneAuraDarkness: Math.max(0, Math.min(0.85, immersionZoneAuraDarkness)) }),
            setImmersionEmberCount: (immersionEmberCount) => set({ immersionEmberCount: Math.max(0, Math.min(60, Math.round(immersionEmberCount))) }),
            setShowImmersionBackgroundImage: (showImmersionBackgroundImage) => set({ showImmersionBackgroundImage }),
            setUseImmersionBackgroundSidePanel: (useImmersionBackgroundSidePanel) => set({ useImmersionBackgroundSidePanel }),
            setIsImmersionTextAnimationsEnabled: (isImmersionTextAnimationsEnabled) => set({ isImmersionTextAnimationsEnabled }),
            setIsClassicMode: (isClassicMode) => set({ isClassicMode }),
            setIsPerformanceMode: (isPerformanceMode) => set({ isPerformanceMode }),
            setKeepScreenAwake: (keepScreenAwake) => set({ keepScreenAwake }),
            setScreenWakeLockStatus: (screenWakeLockStatus) => set({ screenWakeLockStatus }),
            setAccentColor: (accentColor) => set({ accentColor }),
            setBgImage: (bgImage) => set({ bgImage }),
            setBgImageBottom: (bgImageBottom) => set({ bgImageBottom }),
            setFontFamily: (fontFamily) => set({ fontFamily }),
            setUiMode: (uiMode) => set({ uiMode }),
            setIsHighlighterEnabled: (isHighlighterEnabled) => set({ isHighlighterEnabled }),
            setObjectColor: (objectColor) => set({ objectColor }),
            setPlayerColor: (playerColor) => set({ playerColor }),
            setNpcColor: (npcColor) => set({ npcColor }),
            setEnemyColor: (enemyColor) => set({ enemyColor }),
            setNeutralColor: (neutralColor) => set({ neutralColor }),
            setTargetColor: (targetColor) => set({ targetColor }),
            setRoomNameMatchesMap: (roomNameMatchesMap) => set({ roomNameMatchesMap }),
            setExitColorMatchesMap: (exitColorMatchesMap) => set({ exitColorMatchesMap }),
            setRoomColor: (roomColor) => set({ roomColor }),
            setDisableSmoothScroll: (disableSmoothScroll) => set({ disableSmoothScroll }),
            setIsTimestampEnabled: (isTimestampEnabled) => set({ isTimestampEnabled }),
            setKeepOnlyLatestPrompt: (keepOnlyLatestPrompt) => set({ keepOnlyLatestPrompt }),
            setUseEnhancedPrompt: (useEnhancedPrompt) => set({ useEnhancedPrompt }),
            setCollapseRoomDescriptions: (collapseRoomDescriptions) => set({ collapseRoomDescriptions }),
            setExitsBeforeRoomContents: (exitsBeforeRoomContents) => set({ exitsBeforeRoomContents }),
            setCollapseCombatDetails: (collapseCombatDetails) => set({ collapseCombatDetails }),
            setKeepLogTextOnOneLine: (keepLogTextOnOneLine) => set({ keepLogTextOnOneLine }),
            setOneHandedMode: (oneHandedMode) => set({ oneHandedMode }),
            setMobileSlimMode: (mobileSlimMode) => set({ mobileSlimMode }),
            setShowDebugEchoes: (showDebugEchoes) => set({ showDebugEchoes }),
            setShowLegacyButtons: (showLegacyButtons) => set({ showLegacyButtons }),
            setShowDeveloperTools: (showDeveloperTools) => set({ showDeveloperTools }),
            setShowSpectatePromptInLog: (showSpectatePromptInLog) => set({ showSpectatePromptInLog }),
            setEnableTellSpectateControl: (enableTellSpectateControl) => set({ enableTellSpectateControl }),
            setUseMobileAccountPanels: (useMobileAccountPanels) => set({ useMobileAccountPanels }),
            setShowChatWindow: (showChatWindow) => {
                set({ showChatWindow });
                const activeStore = useActiveDockedPanelStore.getState();
                if (showChatWindow) activeStore.setActivePanel('chat');
                else if (activeStore.activePanel === 'chat') activeStore.setActivePanel(null);
            },
            setShowGroupPanel: (showGroupPanel) => set({ showGroupPanel }),
            setShowCommandSuggestions: (showCommandSuggestions) => set({ showCommandSuggestions }),
            setShowControls: (showControls) => set({ showControls }),
            setShowOrganicTerrain: (showOrganicTerrain) => set({ showOrganicTerrain }),
            setHidePrompt: (hidePrompt) => set({ hidePrompt }),
            setShowBlockHeaders: (showBlockHeaders) => set({ showBlockHeaders }),
            setIsSoundEnabled: (isSoundEnabled) => set({ isSoundEnabled }),
            setIsDiscordEnabled: (isDiscordEnabled) => set({ isDiscordEnabled }),
            setIsNewbieMode: (isNewbieMode) => set({ isNewbieMode }),
            setAutoSaveSessions: (autoSaveSessions) => set({ autoSaveSessions }),
            setAutoLootValuables: (autoLootValuables) => set({ autoLootValuables }),
            setSoundTriggers: (soundTriggers) => set({ soundTriggers }),
            setTeleportTargets: (val) => set((state) => {
                const next = typeof val === 'function' ? val(state.teleportTargets) : val;
                const char = state.currentCharacter;
                return {
                    teleportTargets: next,
                    teleportTargetsByCharacter: char
                        ? { ...state.teleportTargetsByCharacter, [char]: next }
                        : state.teleportTargetsByCharacter,
                };
            }),
            setCurrentCharacter: (name) => set((state) => ({
                currentCharacter: name,
                teleportTargets: name ? (state.teleportTargetsByCharacter[name] || []) : [],
            })),
            setCategoryOverrides: (val) => set((state) => {
                const categoryOverrides = typeof val === 'function' ? val(state.categoryOverrides) : val;
                return {
                    categoryOverrides,
                    inlineCategories: combineInlineActionConfigs(categoryOverrides, state.customTraits)
                };
            }),
            setCustomTraits: (val) => set((state) => {
                const customTraits = normalizeCustomTraits(typeof val === 'function' ? val(state.customTraits) : val);
                return {
                    customTraits,
                    inlineCategories: combineInlineActionConfigs(state.categoryOverrides, customTraits)
                };
            }),
            setInlineCategories: (val) => set((state) => {
                const inlineCategories = typeof val === 'function' ? val(state.inlineCategories) : val;
                const { categoryOverrides, customTraits } = splitInlineActionConfigs(inlineCategories);
                return {
                    categoryOverrides,
                    customTraits,
                    inlineCategories: combineInlineActionConfigs(categoryOverrides, customTraits)
                };
            }),
            setFavorites: (val) => set((state) => ({ 
                favorites: typeof val === 'function' ? val(state.favorites) : val 
            })),
            setZoneMusic: (zoneMusic) => set({ zoneMusic }),
            setMasterVolume: (masterVolume) => set({ masterVolume }),
            setPvpMusicEnabled: (pvpMusicEnabled) => set({ pvpMusicEnabled }),
            setPvpMusicVolume: (pvpMusicVolume) => set({ pvpMusicVolume }),
            setSfxVolume: (sfxVolume) => set({ sfxVolume }),
            setUiVolume: (uiVolume) => set({ uiVolume }),
            setMusicVolume: (musicVolume) => set({ musicVolume }),
            setDrumVolume: (drumVolume) => set({ drumVolume: Math.max(0, Math.min(0.65, drumVolume)) }),
            setAllowMapPersistence: (allowMapPersistence) => set({ allowMapPersistence }),
            setUnveilMap: (unveilMap) => set({ unveilMap }),
            setZoneFocusGrayscale: (zoneFocusGrayscale) => set({ zoneFocusGrayscale }),
            setShowMapperToolbar: (showMapperToolbar) => set({ showMapperToolbar }),
            setIsTextRevealEnabled: (isTextRevealEnabled) => set({ isTextRevealEnabled }),
            setShowBackgroundImage: (showBackgroundImage) => set({ showBackgroundImage }),
            setShowTerrainTiles: (showTerrainTiles) => set({ showTerrainTiles }),
            setUseLegacyMapArt: (useLegacyMapArt) => set({ useLegacyMapArt }),
            setHideMapHeaderFooter: (hideMapHeaderFooter) => set({ hideMapHeaderFooter }),
            setShowMapSwipeDirectionLetters: (showMapSwipeDirectionLetters) => set({ showMapSwipeDirectionLetters }),
            setMapDrawerOpacity: (mapDrawerOpacity) => set({ mapDrawerOpacity }),
            setMapBrightness: (value) => set(state => {
                const mapBrightness = Math.max(50, Math.min(100, value));
                return { mapBrightness, ...(state.theme === 'light' ? {mapBrightnessLight:mapBrightness} : {mapBrightnessDark:mapBrightness}) };
            }),
            setMapTileset: (mapTileset) => set({ mapTileset }),
            setSeasonalMapTiles: (seasonalMapTiles) => set({ seasonalMapTiles }),
            setCharacterDrawerOpacity: (characterDrawerOpacity) => set({ characterDrawerOpacity }),
            setBottomBarOpacity: (bottomBarOpacity) => set({ bottomBarOpacity }),
            setMapTileVisuals: (mapTileVisuals) => set((state) => ({
                mapTileVisuals: {
                    ...state.mapTileVisuals,
                    ...mapTileVisuals,
                    terrainColors: {
                        ...(state.mapTileVisuals.terrainColors || {}),
                        ...mapTileVisuals.terrainColors
                    }
                }
            })),
            setMapBackgroundVisuals: (mapBackgroundVisuals) => set((state) => ({
                mapBackgroundVisuals: { ...state.mapBackgroundVisuals, ...mapBackgroundVisuals }
            })),
            resetMapVisuals: () => set({
                mapTileVisuals: DEFAULT_MAP_TILE_VISUALS,
                mapBackgroundVisuals: DEFAULT_MAP_BACKGROUND_VISUALS,
                zoneBackgroundPositions: {}
            }),
            setZoneBackgroundPosition: (zone, position) => set((state) => ({
                zoneBackgroundPositions: {
                    ...state.zoneBackgroundPositions,
                    [zone]: {
                        x: Number.isFinite(position.x) ? Math.max(-300, Math.min(300, position.x)) : 0,
                        y: Number.isFinite(position.y) ? Math.max(-300, Math.min(300, position.y)) : 0
                    }
                }
            })),
            setZoneFilter: (zone, isDarkMode, theme) => set((state) => {
                const nextFilters = { ...state.zoneFilters };
                if (!nextFilters[zone]) {
                    nextFilters[zone] = {
                        dark: {},
                        light: {}
                    };
                }
                const modeKey = isDarkMode ? 'dark' : 'light';
                nextFilters[zone] = {
                    ...nextFilters[zone],
                    [modeKey]: {
                        ...nextFilters[zone][modeKey],
                        ...theme,
                        terrainColors: theme.terrainColors !== undefined
                            ? theme.terrainColors
                            : nextFilters[zone][modeKey]?.terrainColors
                    }
                };
                return { zoneFilters: nextFilters };
            }),
            resetZoneFilters: () => set({ zoneFilters: ZONE_FILTERS }),
        }),
        {
            name: 'mume-settings-storage', storage: safeJsonStorage,
            version: 47,
            migrate: (persistedState: any, version: number) => {
                if (version < 42 && persistedState.mapBackgroundVisuals?.brightness === 0.18) {
                    persistedState.mapBackgroundVisuals.brightness = DEFAULT_MAP_BACKGROUND_VISUALS.brightness;
                }

                if (version < 41 && typeof persistedState.uiVolume !== 'number') {
                    persistedState.uiVolume = typeof persistedState.sfxVolume === 'number'
                        ? persistedState.sfxVolume
                        : 0.5;
                }

                if (version < 40) {
                    persistedState.isReadabilityMode = false;
                }

                if (version < 39) {
                    persistedState.unveilMap = false;
                }

                if (version < 37) {
                    persistedState.showCommandSuggestions = true;
                }

                if (version < 35) {
                    persistedState.autoLootValuables = false;
                }

                if (version < 36 && typeof persistedState.mapBrightness === 'number') {
                    persistedState.mapBrightness = persistedState.mapBrightness === 100
                        ? 50
                        : Math.max(50, Math.min(100, persistedState.mapBrightness));
                }

                if (version < 34) {
                    persistedState.isImmersionWeatherEffectsEnabled = false;
                }

                if (version < 33) {
                    persistedState.isImmersionTextAnimationsEnabled = false;
                }

                if (version < 1) {
                    // Update category IDs to canonical format
                    if (persistedState.inlineCategories && Array.isArray(persistedState.inlineCategories)) {
                        persistedState.inlineCategories = persistedState.inlineCategories.map((cat: any) => {
                            if (typeof cat === 'object' && cat.id) {
                                return {
                                    ...cat,
                                    id: canonicalizeCategoryId(cat.id)
                                };
                            }
                            return cat;
                        });
                    }
                }
                
                if (version < 2) {
                    // Convert zoneMusic from boolean to array
                    if (typeof persistedState.zoneMusic === 'boolean') {
                        persistedState.zoneMusic = [];
                    }
                }

                if (version < 3) {
                    if (persistedState.inlineCategories && Array.isArray(persistedState.inlineCategories)) {
                        persistedState.inlineCategories = persistedState.inlineCategories.map((config: any) => {
                            if (!config || typeof config !== 'object' || !config.id) return config;
                            const categoryId = toCategoryId(config.id);
                            const traitId = toTraitId(config.id);
                            const defaultTraitIds = Array.isArray(config.defaultTraitIds)
                                ? config.defaultTraitIds.map((id: string) => toTraitId(id) || id)
                                : config.defaultTraitIds;

                            return {
                                ...config,
                                id: categoryId || traitId || config.id,
                                defaultTraitIds
                            };
                        });
                    }
                }

                if (version < 5) {
                    if (persistedState.isImmersionMode !== false && (!persistedState.theme || persistedState.theme === 'dark')) {
                        persistedState.theme = 'immersion';
                    }
                }

                if (version < 6) {
                    const legacyTheme = persistedState.theme;
                    const legacyImmersionMode = persistedState.isImmersionMode;
                    persistedState.isImmersionMode = legacyTheme === 'immersion'
                        ? true
                        : legacyImmersionMode ?? false;
                    persistedState.theme = legacyTheme === 'light' ? 'light' : 'dark';
                }

                if (version < 7) {
                    // Magic keys are now scoped per character. Drop the legacy global list
                    // (keys expire after 24h anyway, so losses are bounded) and start fresh.
                    persistedState.teleportTargetsByCharacter = {};
                    delete persistedState.teleportTargets;
                }

                if (version < 4 || !persistedState.categoryOverrides || !persistedState.customTraits) {
                    const split = splitInlineActionConfigs(persistedState.inlineCategories || []);
                    persistedState.categoryOverrides = persistedState.categoryOverrides || split.categoryOverrides;
                    persistedState.customTraits = persistedState.customTraits || split.customTraits;
                    persistedState.inlineCategories = combineInlineActionConfigs(
                        persistedState.categoryOverrides,
                        persistedState.customTraits
                    );
                }
                
                if (version < 8) {
                    if (persistedState.hidePrompt === undefined) {
                        persistedState.hidePrompt = false;
                    }
                }
                
                if (version < 9) {
                    if (persistedState.showBlockHeaders === undefined) {
                        persistedState.showBlockHeaders = false;
                    }
                }

                if (version < 10) {
                    const oldDefaultNpcColors = new Set([
                        'rgba(253, 224, 71, 0.95)',
                        '#fde047',
                        'rgb(253, 224, 71)'
                    ]);
                    if (!persistedState.npcColor || oldDefaultNpcColors.has(String(persistedState.npcColor).toLowerCase())) {
                        persistedState.npcColor = COLOR_NPC;
                    }
                }

                if (version < 12) {
                    const oldDefaultAllyColors = new Set([
                        '#89cff0',
                        'rgb(137, 207, 240)',
                        '#22c55e',
                        'rgb(34, 197, 94)',
                        '#4173e6',
                    ]);
                    const playerColor = String(persistedState.playerColor || '').toLowerCase();
                    if (!playerColor || oldDefaultAllyColors.has(playerColor)) {
                        persistedState.playerColor = COLOR_ALLY;
                    }

                    if (Array.isArray(persistedState.categoryOverrides)) {
                        persistedState.categoryOverrides = persistedState.categoryOverrides.map((override: CategoryOverride) => {
                            const id = toCategoryId(override.id) || override.id;
                            const color = String(override.color || '').toLowerCase();
                            if ((id === 'cat-ally' || id === 'cat-ally-remote') && oldDefaultAllyColors.has(color)) {
                                  return { ...override, color: COLOR_ALLY };
                            }
                            return override;
                        });
                    }
                }

                if (version < 13) {
                    persistedState.mapTileVisuals = {
                        ...DEFAULT_MAP_TILE_VISUALS,
                        ...(persistedState.mapTileVisuals || {}),
                        terrainColors: {
                            ...DEFAULT_TERRAIN_COLORS,
                            ...(persistedState.mapTileVisuals?.terrainColors || {})
                        }
                    };
                    persistedState.mapBackgroundVisuals = {
                        ...DEFAULT_MAP_BACKGROUND_VISUALS,
                        ...(persistedState.mapBackgroundVisuals || {})
                    };
                }

                if (version < 14) {
                    persistedState.showBackgroundImage = true;
                }

                if (version < 16) {
                    delete persistedState.showBackgroundGrid;
                }

                if (version < 17) {
                    if (persistedState.mapTileVisuals?.terrainColors) {
                        const cleanColors = { ...persistedState.mapTileVisuals.terrainColors };
                        Object.keys(cleanColors).forEach(k => {
                            if (cleanColors[k] === DEFAULT_TERRAIN_COLORS[k]) {
                                delete cleanColors[k];
                            }
                        });
                        persistedState.mapTileVisuals.terrainColors = cleanColors;
                    }
                }

                if (version < 18) {
                    if (!persistedState.fontFamily || persistedState.fontFamily === LEGACY_DEFAULT_FONT_FAMILY) {
                        persistedState.fontFamily = DEFAULT_FONT_FAMILY;
                    }
                }

                if (version < 19) {
                    if (persistedState.accentColor === '#f48f3c') {
                        persistedState.accentColor = '#d4aa00';
                    }
                }

                if (version < 21) {
                    if (!persistedState.fontFamily || persistedState.fontFamily === "'Roboto Mono', monospace") {
                        persistedState.fontFamily = "'Iosevka', monospace";
                    }
                }

                if (version < 22) {
                    if (persistedState.mapDrawerOpacity === undefined) {
                        persistedState.mapDrawerOpacity = 1.0;
                    }
                }

                if (version < 23) {
                    if (persistedState.characterDrawerOpacity === undefined) {
                        persistedState.characterDrawerOpacity = 1.0;
                    }
                }

                if (version < 24) {
                    if (persistedState.bottomBarOpacity === undefined) {
                        persistedState.bottomBarOpacity = 1.0;
                    }
                }

                if (version < 25) {
                    if (persistedState.useLegacyMapArt === undefined) {
                        persistedState.useLegacyMapArt = true;
                    }
                }

                if (version < 26) {
                    persistedState.isImmersionMode = false;
                }

                if (version < 27) {
                    if (!persistedState.fontFamily || persistedState.fontFamily === "'Iosevka', monospace") {
                        persistedState.fontFamily = DEFAULT_FONT_FAMILY;
                    }
                }

                if (version < 29) {
                    const previousAllyDefaultColors = new Set(['#6c71f9', 'rgb(108, 113, 249)']);
                    const playerColor = String(persistedState.playerColor || '').toLowerCase();
                    if (!playerColor || previousAllyDefaultColors.has(playerColor)) {
                        persistedState.playerColor = COLOR_ALLY;
                    }
                    if (Array.isArray(persistedState.categoryOverrides)) {
                        persistedState.categoryOverrides = persistedState.categoryOverrides.map((override: CategoryOverride) => {
                            const id = toCategoryId(override.id) || override.id;
                            const color = String(override.color || '').toLowerCase();
                            if ((id === 'cat-ally' || id === 'cat-ally-remote') && previousAllyDefaultColors.has(color)) {
                                return { ...override, color: COLOR_ALLY };
                            }
                            return override;
                        });
                    }
                }

                if (version < 30) {
                    persistedState.drumVolume = typeof persistedState.musicVolume === 'number'
                        ? persistedState.musicVolume
                        : 0.5;
                }

                if (version < 31 && typeof persistedState.drumVolume === 'number') {
                    persistedState.drumVolume = Math.max(0, Math.min(0.65, persistedState.drumVolume));
                }

                if (Array.isArray(persistedState.zoneMusic)) {
                    persistedState.zoneMusic = persistedState.zoneMusic
                        .filter((mapping: ZoneMusicMapping) => {
                            const zone = mapping.zone.trim().toLowerCase().replace(/^the\s+/, '');
                            return zone !== 'bree land';
                        })
                        .map((mapping: ZoneMusicMapping) => ({
                            ...mapping,
                            url: Array.isArray(mapping.url) ? mapping.url[0] || '' : mapping.url
                        }));
                }

                if (version < 44) {
                    const previousSfxVolume = persistedState.sfxVolume;
                    if (typeof previousSfxVolume === 'number' && previousSfxVolume === 0.5) {
                        persistedState.sfxVolume = 0.3;
                    }
                    if (persistedState.uiVolume === undefined) {
                        if (previousSfxVolume === undefined || previousSfxVolume === 0.5) {
                            persistedState.uiVolume = 0.2;
                        }
                    } else if (persistedState.uiVolume === 0.5) {
                        persistedState.uiVolume = 0.2;
                    }
                }

                if (version < 43) {
                    if (String(persistedState.playerColor || '').toLowerCase() === '#61c290') persistedState.playerColor = COLOR_ALLY;
                    if (String(persistedState.npcColor || '').toLowerCase() === '#ababab') persistedState.npcColor = COLOR_NPC;
                    if (Array.isArray(persistedState.categoryOverrides)) {
                        persistedState.categoryOverrides = persistedState.categoryOverrides.map((override: CategoryOverride) => {
                            const id = toCategoryId(override.id) || override.id;
                            const color = String(override.color || '').toLowerCase();
                            if ((id === 'cat-ally' || id === 'cat-ally-remote') && color === '#61c290') return { ...override, color: COLOR_ALLY };
                            if (id === 'cat-npc' && color === '#ababab') return { ...override, color: COLOR_NPC };
                            return override;
                        });
                    }
                }

                if (version < 46) {
                    const isPreviousAllyDefault = (color: unknown) => String(color || '').toLowerCase() === '#55b054';
                    if (isPreviousAllyDefault(persistedState.playerColor)) persistedState.playerColor = COLOR_ALLY;
                    if (Array.isArray(persistedState.categoryOverrides)) {
                        persistedState.categoryOverrides = persistedState.categoryOverrides.map((override: CategoryOverride) => {
                            const id = toCategoryId(override.id) || override.id;
                            return (id === 'cat-ally' || id === 'cat-ally-remote') && isPreviousAllyDefault(override.color)
                                ? { ...override, color: COLOR_ALLY }
                                : override;
                        });
                    }
                }

                if (version < 47) {
                    const isPrevAlly = (color: unknown) => String(color || '').toLowerCase() === '#6cb4de';
                    if (isPrevAlly(persistedState.playerColor)) persistedState.playerColor = COLOR_ALLY;
                    if (String(persistedState.objectColor || '').toLowerCase() === '#ffffff') persistedState.objectColor = COLOR_OBJ;
                    if (String(persistedState.roomColor || '').toLowerCase() === '#5ec975') persistedState.roomColor = COLOR_ROOM;
                    const overrides: CategoryOverride[] = Array.isArray(persistedState.categoryOverrides)
                        ? persistedState.categoryOverrides.map((override: CategoryOverride) => {
                            const id = toCategoryId(override.id) || override.id;
                            return (id === 'cat-ally' || id === 'cat-ally-remote') && isPrevAlly(override.color)
                                ? { ...override, color: COLOR_ALLY }
                                : override;
                        })
                        : [];
                    const hasContainerOverride = overrides.some(o => (toCategoryId(o.id) || o.id) === 'cat-container-item');
                    persistedState.categoryOverrides = hasContainerOverride
                        ? overrides
                        : [...overrides, { id: 'cat-container-item', kind: 'object', color: '#ffffff' }];
                }

                return persistedState;
            },
            merge: (persistedState: any, currentState) => {
                if (!persistedState) return currentState;
                const merged = { ...currentState, ...(persistedState || {}) } as SettingsState;
                merged.customTraits = normalizeCustomTraits(merged.customTraits || []);
                if (typeof persistedState?.uiVolume !== 'number') {
                    merged.uiVolume = typeof persistedState?.sfxVolume === 'number'
                        ? persistedState.sfxVolume
                        : currentState.uiVolume;
                }
                merged.hasCustomTacticalPanelBlur = false;
                merged.useTacticalPanelBlur = false;
                merged.zoneMusic = (merged.zoneMusic || [])
                    .filter(mapping => {
                        const zone = mapping.zone.trim().toLowerCase().replace(/^the\s+/, '');
                        return zone !== 'bree land';
                    })
                    .map(mapping => ({
                        ...mapping,
                        url: Array.isArray(mapping.url) ? mapping.url[0] || '' : mapping.url
                    }));
                merged.inlineCategories = combineInlineActionConfigs(
                    merged.categoryOverrides || [],
                    merged.customTraits || []
                );

                const persistedColors = merged.mapTileVisuals?.terrainColors || {};
                const cleanedColors: Record<string, string> = {};
                Object.keys(persistedColors).forEach(k => {
                    if (persistedColors[k] && persistedColors[k] !== DEFAULT_TERRAIN_COLORS[k]) {
                        cleanedColors[k] = persistedColors[k];
                    }
                });

                merged.mapTileVisuals = {
                    ...DEFAULT_MAP_TILE_VISUALS,
                    ...(merged.mapTileVisuals || {}),
                    terrainColors: cleanedColors
                };
                merged.mapBackgroundVisuals = {
                    ...DEFAULT_MAP_BACKGROUND_VISUALS,
                    ...(merged.mapBackgroundVisuals || {})
                };
                merged.mapBrightness = Math.max(50, Math.min(100, merged.mapBrightness ?? 100));
                merged.mapBrightnessDark = Math.max(50, Math.min(100, persistedState?.mapBrightnessDark ?? merged.mapBrightness));
                merged.mapBrightnessLight = Math.max(50, Math.min(100, persistedState?.mapBrightnessLight
                    ?? (merged.theme === 'light' && merged.mapBrightness !== 50 ? merged.mapBrightness : 100)));
                merged.mapBrightness = merged.theme === 'light' ? merged.mapBrightnessLight : merged.mapBrightnessDark;
                merged.mapTileset = merged.mapTileset === 'classic' ? 'classic' : 'retro';
                merged.seasonalMapTiles = merged.seasonalMapTiles ?? true;
                merged.showBackgroundImage = merged.showBackgroundImage ?? true;
                merged.useLegacyMapArt = merged.useLegacyMapArt ?? true;
                merged.hideMapHeaderFooter = merged.hideMapHeaderFooter ?? false;
                merged.showMapSwipeDirectionLetters = merged.showMapSwipeDirectionLetters ?? true;
                merged.showChatWindow = merged.showChatWindow ?? false;
                merged.showGroupPanel = merged.showGroupPanel ?? false;
                merged.showCommandSuggestions = merged.showCommandSuggestions ?? true;
                merged.isImmersionWeatherEffectsEnabled = merged.isImmersionWeatherEffectsEnabled ?? false;
                merged.isImmersionAmbientLightingEnabled = merged.isImmersionAmbientLightingEnabled ?? merged.isImmersionWeatherEffectsEnabled;
                merged.isImmersionTerrainGlowEnabled = merged.isImmersionTerrainGlowEnabled ?? merged.isImmersionAmbientLightingEnabled;
                merged.isImmersionZoneAuraEnabled = merged.isImmersionZoneAuraEnabled ?? merged.isImmersionAmbientLightingEnabled;
                merged.isImmersionEmbersEnabled = merged.isImmersionEmbersEnabled ?? merged.isImmersionAmbientLightingEnabled;
                merged.immersionZoneAuraColorStrength = Math.max(0, Math.min(0.5, merged.immersionZoneAuraColorStrength ?? 0.35));
                merged.immersionZoneAuraDarkness = Math.max(0, Math.min(0.85, merged.immersionZoneAuraDarkness ?? 0.85));
                merged.immersionEmberCount = Math.max(0, Math.min(60, Math.round(merged.immersionEmberCount ?? 24)));
                merged.showImmersionBackgroundImage = merged.showImmersionBackgroundImage ?? true;
                merged.useImmersionBackgroundSidePanel = merged.useImmersionBackgroundSidePanel ?? false;
                merged.isImmersionTextAnimationsEnabled = merged.isImmersionTextAnimationsEnabled ?? false;
                merged.isEdgeLightingEnabled = merged.isEdgeLightingEnabled ?? true;
                merged.isObsidianMode = merged.theme === 'light' ? false : (persistedState.isObsidianMode ?? false);
                merged.isRetroMode = merged.theme === 'light' ? false : (persistedState.isRetroMode ?? false);
                if (merged.isRetroMode) merged.isObsidianMode = true;
                merged.retroColorPalette = persistedState.retroColorPalette ?? 'black';
                if (merged.retroColorPalette !== 'parchment' && merged.retroColorPalette !== 'slate') merged.retroColorPalette = 'black';
                merged.retroUseEnhancedPrompt = persistedState?.retroUseEnhancedPrompt ?? merged.useEnhancedPrompt ?? true;
                merged.retroKeepOnlyLatestPrompt = persistedState?.retroKeepOnlyLatestPrompt ?? merged.keepOnlyLatestPrompt ?? false;
                merged.retroCompactRoomDetails = persistedState?.retroCompactRoomDetails
                    ?? persistedState?.retroCollapseRoomDescriptions
                    ?? merged.collapseRoomDescriptions
                    ?? false;
                merged.retroCollapseRoomDescriptions = persistedState?.retroCollapseRoomDescriptions ?? merged.collapseRoomDescriptions ?? false;
                merged.retroCollapseCombatDetails = persistedState?.retroCollapseCombatDetails ?? merged.collapseCombatDetails ?? false;
                merged.retroCompactCombatMessages = persistedState?.retroCompactCombatMessages ?? persistedState?.retroCollapseCombatDetails ?? merged.collapseCombatDetails ?? false;
                merged.retroLargeRoomNames = persistedState?.retroLargeRoomNames ?? true;
                merged.retroLargeInlineElements = persistedState?.retroLargeInlineElements ?? merged.retroLargeRoomNames;
                merged.retroStickyRoomName = persistedState?.retroStickyRoomName === true;
                merged.retroPanelContainers = persistedState?.retroPanelContainers ?? true;
                merged.retroInlineButtonDottedUnderlines = persistedState?.retroInlineButtonDottedUnderlines ?? true;
                merged.retroShowResourceGains = persistedState?.retroShowResourceGains ?? true;
                merged.retroEquipmentColors = persistedState?.retroEquipmentColors ?? false;
                merged.retroVanillaEntityColors = persistedState?.retroVanillaEntityColors ?? false;
                merged.retroMatchCombatEntityColor = persistedState?.retroMatchCombatEntityColor ?? true;
                merged.retroMobileTerminalDeck = persistedState?.retroMobileTerminalDeck ?? true;
                merged.keepOnlyLatestPrompt = merged.keepOnlyLatestPrompt ?? false;
                let validFilters = merged.zoneFilters;
                if (validFilters) {
                    const firstKey = Object.keys(validFilters)[0];
                    if (firstKey && (
                        typeof (validFilters[firstKey]?.dark as any)?.filter === 'string' ||
                        typeof (validFilters[firstKey]?.dark as any)?.brightness === 'number'
                    )) {
                        validFilters = currentState.zoneFilters;
                    }
                }
                merged.zoneFilters = {
                    ...currentState.zoneFilters,
                    ...(validFilters || {})
                };
                merged.isTextRevealEnabled = false;
                return merged;
            },
            partialize: (state) => {
                const {
                    inlineCategories: _inlineCategories,
                    teleportTargets: _teleportTargets,
                    currentCharacter: _currentCharacter,
                    screenWakeLockStatus: _screenWakeLockStatus,
                    ...persisted
                } = state;
                return persisted;
            }
        }
    )
);

export const getSettings = () => useSettingsStore.getState();
