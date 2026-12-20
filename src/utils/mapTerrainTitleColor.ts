/** @file mapTerrainTitleColor.ts — Representative backgrounds from the map terrain tiles. */
import { normalizeTerrain } from '../components/Mapper/mapperUtils';
import { getRetroTerrainBaseColor } from '../components/Mapper/performance/retroTerrainPixels';
import { RETRO_SEASON_PALETTES } from '../components/Mapper/performance/retroSeasonPalettes';
import type { MapSeason, MapTileset } from '../components/Mapper/performance/protocol';
import { MUME_MONTH_DETAILS } from './mumeTimeUtils';

// --- Logic Section ---
// Median opaque colors of the bundled classic terrain textures. Textured tiles
// have many pixels, so their representative background is not a single pixel.
const CLASSIC: Record<string, string> = {
    Building: '#c3c3c3', City: '#bababa', Field: '#585f1a', Forest: '#4f5827',
    Hills: '#5b6021', Mountains: '#5a5e22', Shallows: '#4f5c81', Water: '#004784',
    Rapids: '#004784', Underwater: '#00223f', Road: '#585f1a', Brush: '#4d541f',
    Tunnel: '#c3c3c3', Cavern: '#c3c3c3',
};
const RETRO_LAYERS: Record<string, number> = {
    Building: 1, City: 2, Field: 3, Forest: 4, Hills: 5, Mountains: 6,
    Shallows: 7, Water: 8, Rapids: 9, Underwater: 10, Brush: 12, Tunnel: 13, Cavern: 14,
};

const DEFAULT_BRIGHTNESS_MIN = 0.56;
const DEFAULT_BRIGHTNESS_MAX = 0.68;

function getRetroFeatureAccentColor(name: string, palette: (typeof RETRO_SEASON_PALETTES)[MapSeason]): string | undefined {
    if (name === 'Forest') return palette.forestLeft;
    if (name === 'Brush') return palette.brushTop;
    if (name === 'Hills') return palette.hillsTop;
    if (name === 'Mountains') return palette.mtnLeft;
    return undefined;
}

const CLASSIC_FEATURE_ACCENTS: Record<string, string> = {
    Forest: '#2f6e3e',
    Brush: '#6d7a2b',
    Hills: '#b08b3c',
    Mountains: '#6f8199',
};

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
    if (s === 0) {
        const v = Math.round(l * 255);
        return [v, v, v];
    }
    const hue2rgb = (p: number, q: number, t: number): number => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
        Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
        Math.round(hue2rgb(p, q, h) * 255),
        Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    ];
}

function toBoldTerrainHex(channels: number[], brightnessFactor: number): string {
    const [h, s] = rgbToHsl(
        Math.max(0, Math.min(255, channels[0] ?? 0)),
        Math.max(0, Math.min(255, channels[1] ?? 0)),
        Math.max(0, Math.min(255, channels[2] ?? 0)),
    );
    // Keep neutral/stone/winter tones crisp without adding artificial tint;
    // boost chromatic terrain hues so brown, green, blue, etc. stand out cleanly.
    const boldSat = s < 0.08 ? s : Math.min(0.78, Math.max(0.58, s * 1.15 + 0.16));
    const t = Math.max(0, Math.min(1, (brightnessFactor - 0.5) / 0.5));
    const targetLight = DEFAULT_BRIGHTNESS_MIN + (DEFAULT_BRIGHTNESS_MAX - DEFAULT_BRIGHTNESS_MIN) * t;
    const boldLight = s < 0.08 ? Math.min(0.86, targetLight + 0.14) : targetLight;
    const rgb = hslToRgb(h, boldSat, boldLight);
    return `#${rgb.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function getMapSeason(month: string | undefined, season: string | undefined, seasonal: boolean): MapSeason {
    if (!seasonal) return 'summer';
    const monthKey = month && Object.keys(MUME_MONTH_DETAILS).find(key => key.toLowerCase() === month.toLowerCase());
    const candidate = (monthKey ? MUME_MONTH_DETAILS[monthKey]?.season : season)?.toLowerCase();
    return candidate === 'spring' || candidate === 'summer' || candidate === 'autumn' || candidate === 'winter' ? candidate : 'summer';
}

export function getMapTerrainTitleColor(terrain: string | null | undefined, tileset: MapTileset, season: MapSeason, brightness: number): string | null {
    if (!terrain?.trim()) return null;
    const name = normalizeTerrain(terrain);
    const palette = RETRO_SEASON_PALETTES[season];
    const base = tileset === 'retro'
        ? name === 'Road' ? palette.roadFill : RETRO_LAYERS[name] ? getRetroTerrainBaseColor(RETRO_LAYERS[name], palette) : undefined
        : CLASSIC[name];
    if (!base) return null;
    const mapBrightness = Math.max(50, Math.min(100, brightness)) / 100;
    // A rich warm brown keeps building text legible and distinct against a dark log
    // while still reflecting the indoor tile and map brightness.
    if (tileset === 'retro' && name === 'Building') {
        return toBoldTerrainHex([192, 120, 64], mapBrightness);
    }
    const channels = [1, 3, 5].map(index => parseInt(base.slice(index, index + 2), 16));
    return toBoldTerrainHex(channels, mapBrightness);
}

/** Accent color of the feature icon drawn over a shared ground tile (e.g. trees, hills, peaks). */
export function getMapTerrainFeatureColor(terrain: string | null | undefined, tileset: MapTileset, season: MapSeason, brightness: number): string | null {
    if (!terrain?.trim()) return null;
    const name = normalizeTerrain(terrain);
    const palette = RETRO_SEASON_PALETTES[season];
    const accent = tileset === 'retro' ? getRetroFeatureAccentColor(name, palette) : CLASSIC_FEATURE_ACCENTS[name];
    if (!accent) return null;
    const mapBrightness = Math.max(50, Math.min(100, brightness)) / 100;
    const channels = [1, 3, 5].map(index => parseInt(accent.slice(index, index + 2), 16));
    return toBoldTerrainHex(channels, mapBrightness);
}
