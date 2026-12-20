/**
 * @file Generates procedural retro road (A128) and trail (A64) tiles for FastMapRenderer.
 */
// --- Logic Section ---

import type { MapSeason } from './protocol';
import { RETRO_SEASON_PALETTES } from './retroSeasonPalettes';

export const RETRO_ROAD_LAYER_START = 15;
export const RETRO_ROAD_LAYER_COUNT = 16;
export const RETRO_TRAIL_LAYER_COUNT = 16;

function flipRowsVertical(src: Uint8ClampedArray, size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rowBytes = size * 4;
  // Flip rows vertically so row 0 lands at the bottom, matching imageOrientation: 'flipY'.
  for (let y = 0; y < size; y++) {
    out.set(src.subarray(y * rowBytes, (y + 1) * rowBytes), (size - 1 - y) * rowBytes);
  }
  return out;
}

function drawRoadMask(ctx: OffscreenCanvasRenderingContext2D, mask: number, roadWidth: number, color: string): void {
  const half = roadWidth / 2;
  ctx.fillStyle = color;
  ctx.fillRect(16 - half, 16 - half, roadWidth, roadWidth);
  if (mask & 1) ctx.fillRect(16 - half, 0, roadWidth, 16); // N
  if (mask & 2) ctx.fillRect(16 - half, 16, roadWidth, 16); // S
  if (mask & 4) ctx.fillRect(16, 16 - half, 16, roadWidth); // E
  if (mask & 8) ctx.fillRect(0, 16 - half, 16, roadWidth); // W
}

function fallbackRoadPixels(size: number, transparentBg: boolean, roadBgHex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  if (transparentBg) return out;
  const n = Number.parseInt(roadBgHex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  for (let i = 0; i < out.length; i += 4) {
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = 255;
  }
  return out;
}

export function createRetroRoadPixels(
  mask: number,
  size: number,
  transparentBg: boolean,
  season: MapSeason = 'summer',
): Uint8Array<ArrayBuffer> | null {
  if (!Number.isInteger(mask) || mask < 0 || mask >= RETRO_ROAD_LAYER_COUNT || size <= 0) return null;
  const p = RETRO_SEASON_PALETTES[season];
  if (typeof OffscreenCanvas === 'undefined') return fallbackRoadPixels(size, transparentBg, p.roadBg);

  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return fallbackRoadPixels(size, transparentBg, p.roadBg);

  ctx.save();
  ctx.scale(size / 32, size / 32);
  if (!transparentBg) {
    ctx.fillStyle = p.roadBg;
    ctx.fillRect(0, 0, 32, 32);
  }
  const roadWidth = transparentBg ? 8 : 12;
  drawRoadMask(ctx, mask, roadWidth + 2, p.roadCurb);
  drawRoadMask(ctx, mask, roadWidth, p.roadFill);
  ctx.fillStyle = p.roadHighlight;
  ctx.fillRect(15, 15, 2, 2);
  ctx.restore();

  return flipRowsVertical(ctx.getImageData(0, 0, size, size).data, size);
}
