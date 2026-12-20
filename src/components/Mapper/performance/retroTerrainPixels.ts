/**
 * @file Generates procedural retro faceted terrain tiles for the FastMapRenderer 128x128 texture array.
 */
// --- Logic Section ---

import type { MapSeason } from './protocol';
import { RETRO_SEASON_PALETTES, type RetroSeasonPalette } from './retroSeasonPalettes';

export const RETRO_TERRAIN_LAYER_COUNT = 15;
export const RETRO_WALL_PAD_LAYER_START = 96;
export const RETRO_WALL_PAD_LAYER_COUNT = 8;

type Point = readonly [number, number];

export function getRetroTerrainBaseColor(layer: number, p: RetroSeasonPalette): string {
  switch (layer) {
    case 1: return '#52453a'; // indoors
    case 2: return '#4f545c'; // city
    case 3:
    case 4:
    case 5:
    case 6:
    case 12:
      return p.fieldBase;
    case 7: return p.shallow;
    case 8: return p.water;
    case 9: return p.rapids;
    case 10: return '#071e38'; // underwater
    case 11: return p.roadBg;
    case 13: return '#3a3e47'; // tunnel floor
    case 14: return '#2e343d'; // cavern floor
    default: return '#22262b';
  }
}

function fillPoly(ctx: OffscreenCanvasRenderingContext2D, pts: readonly Point[], color: string): void {
  if (pts.length === 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
  ctx.fill();
}

function drawTerrainStamp(ctx: OffscreenCanvasRenderingContext2D, layer: number, p: RetroSeasonPalette): void {
  switch (layer) {
    case 1: // indoors
      ctx.strokeStyle = '#6b5a4c';
      ctx.lineWidth = 1;
      ctx.strokeRect(2.5, 2.5, 27, 27);
      break;
    case 2: // city
      ctx.fillStyle = '#6b727d';
      ctx.fillRect(17, 23, 6, 5);
      ctx.fillStyle = '#5e6570';
      ctx.fillRect(24, 23, 5, 5);
      ctx.fillStyle = '#777f8c';
      ctx.fillRect(20, 18, 6, 4);
      break;
    case 3: // field (clean flat seasonal meadow fill, no stamp)
      break;
    case 4: // forest
      fillPoly(ctx, [[23, 15], [16, 26], [23, 26]], p.forestLeft);
      fillPoly(ctx, [[23, 15], [30, 26], [23, 26]], p.forestRight);
      ctx.fillStyle = '#5c422a';
      ctx.fillRect(22, 26, 2, 3);
      break;
    case 5: // hills
      fillPoly(ctx, [[14, 29], [18, 21], [26, 21], [30, 29]], p.hillsSide);
      fillPoly(ctx, [[18, 21], [26, 21], [24.5, 23.5], [19.5, 23.5]], p.hillsTop);
      break;
    case 6: // mountains
      fillPoly(ctx, [[22, 15], [14, 29], [22, 29]], p.mtnLeft);
      fillPoly(ctx, [[22, 15], [30, 29], [22, 29]], p.mtnRight);
      fillPoly(ctx, [[22, 15], [25, 21], [22, 23], [19.5, 20.5]], p.mtnCap);
      break;
    case 7: // shallow
      ctx.fillStyle = '#67c8e8';
      ctx.fillRect(17, 22, 8, 2);
      ctx.fillStyle = '#9ae0f5';
      ctx.fillRect(20, 26, 9, 2);
      break;
    case 9: // rapids (Wave Crests)
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(16, 22);
      ctx.quadraticCurveTo(19.5, 19, 23, 22);
      ctx.quadraticCurveTo(26.5, 25, 30, 22);
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(17, 27);
      ctx.quadraticCurveTo(20.5, 24, 24, 27);
      ctx.quadraticCurveTo(27, 29.5, 30, 27);
      ctx.stroke();
      break;
    case 10: // underwater
      ctx.fillStyle = '#041224';
      ctx.fillRect(0, 0, 32, 2);
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(21, 25, 3, 3);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(26, 20, 2, 2);
      break;
    case 11: // road
      fillPoly(ctx, [[18, 28], [21, 23], [27, 23], [29, 28]], p.roadCurb);
      fillPoly(ctx, [[21, 23], [27, 23], [26, 25], [22, 25]], p.roadFill);
      break;
    case 12: // brush (rounded 3-lobe shrub cluster, distinct from faceted hills)
      ctx.fillStyle = p.brushMid;
      ctx.beginPath();
      ctx.arc(19.5, 25.5, 3.2, 0, Math.PI * 2);
      ctx.arc(26.5, 25.5, 3.2, 0, Math.PI * 2);
      ctx.arc(23, 22.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.brushTop;
      ctx.beginPath();
      ctx.arc(22.5, 21.8, 2.2, 0, Math.PI * 2);
      ctx.arc(19.2, 24.8, 1.5, 0, Math.PI * 2);
      ctx.fill();
      if (p.blossom) {
        ctx.fillStyle = p.blossom;
        ctx.fillRect(24.5, 23.5, 1.8, 1.8);
      }
      break;
    case 13: // tunnel (borderless floor; blocked edges get directional rock padding)
      break;
    case 14: // cavern (borderless floor + subtle flecks; blocked edges get directional rock padding)
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 24, 2, 2);
      ctx.fillRect(24, 8, 2, 2);
      break;
    default:
      break;
  }
}

function hexToRgba(hex: string): readonly [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function solidFallbackPixels(hex: string, size: number): Uint8Array<ArrayBuffer> {
  const [r, g, b, a] = hexToRgba(hex);
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  for (let i = 0; i < out.length; i += 4) {
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }
  return out;
}

export function createRetroTerrainPixels(layer: number, size: number, season: MapSeason = 'summer'): Uint8Array<ArrayBuffer> | null {
  if (!Number.isInteger(layer) || layer < 0 || layer >= RETRO_TERRAIN_LAYER_COUNT || size <= 0) return null;
  const palette = RETRO_SEASON_PALETTES[season];
  const baseHex = getRetroTerrainBaseColor(layer, palette);
  if (typeof OffscreenCanvas === 'undefined') return solidFallbackPixels(baseHex, size);

  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return solidFallbackPixels(baseHex, size);

  ctx.save();
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 32, 32);
  drawTerrainStamp(ctx, layer, palette);
  ctx.restore();

  const src = ctx.getImageData(0, 0, size, size).data;
  return flipRowsVertical(src, size);
}

function flipRowsVertical(src: Uint8ClampedArray, size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rowBytes = size * 4;
  // Flip rows vertically so row 0 lands at the bottom, matching imageOrientation: 'flipY'.
  for (let y = 0; y < size; y++) {
    out.set(src.subarray(y * rowBytes, (y + 1) * rowBytes), (size - 1 - y) * rowBytes);
  }
  return out;
}

export function createRetroWallPadPixels(layer: number, size: number, transparent: boolean): Uint8Array<ArrayBuffer> | null {
  if (!Number.isInteger(layer) || layer < RETRO_WALL_PAD_LAYER_START || layer >= RETRO_WALL_PAD_LAYER_START + RETRO_WALL_PAD_LAYER_COUNT || size <= 0) {
    return null;
  }
  if (transparent) return new Uint8Array(new ArrayBuffer(size * size * 4));
  const offset = layer - RETRO_WALL_PAD_LAYER_START;
  const isTunnel = offset < 4;
  const dir = offset % 4;
  const color = isTunnel ? '#4a505a' : '#444b55';
  const thickness = isTunnel ? 7.5 : 4;
  if (typeof OffscreenCanvas === 'undefined') return solidFallbackPixels(color, size);

  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return solidFallbackPixels(color, size);

  ctx.save();
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = color;
  if (dir === 0) ctx.fillRect(0, 0, 32, thickness);
  else if (dir === 1) ctx.fillRect(0, 32 - thickness, 32, thickness);
  else if (dir === 2) ctx.fillRect(32 - thickness, 0, thickness, 32);
  else ctx.fillRect(0, 0, thickness, 32);
  ctx.restore();
  return flipRowsVertical(ctx.getImageData(0, 0, size, size).data, size);
}
