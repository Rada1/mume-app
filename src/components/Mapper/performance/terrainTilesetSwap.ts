/**
 * @file Swaps terrain, road, trail, and wall-padding layers in FastMapRenderer between classic and retro tilesets.
 */
// --- Logic Section ---

import type { MapSeason, MapTileset } from './protocol';
import {
  RETRO_ROAD_LAYER_COUNT,
  RETRO_ROAD_LAYER_START,
  RETRO_TRAIL_LAYER_COUNT,
  createRetroRoadPixels,
} from './retroRoadPixels';
import {
  RETRO_TERRAIN_LAYER_COUNT,
  RETRO_WALL_PAD_LAYER_COUNT,
  RETRO_WALL_PAD_LAYER_START,
  createRetroTerrainPixels,
  createRetroWallPadPixels,
} from './retroTerrainPixels';

function uploadLayerPixels(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  layer: number,
  size: number,
  pixels: Uint8Array<ArrayBuffer> | null,
): void {
  if (!pixels) return;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
}

async function uploadClassicLayers(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  files: readonly string[],
  size: number,
  layerCount: number,
): Promise<void> {
  const layers = Array.from({ length: layerCount }, (_, i) => i);
  await Promise.all(layers.map(async layer => {
    const file = files[layer];
    if (!file) return;
    const response = await fetch(`/assets/mmapper/pixmaps/${file}`);
    if (!response.ok) throw new Error(`Could not load map texture ${file} (${response.status}).`);
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
    try {
      if (bitmap.width !== size || bitmap.height !== size) throw new Error(`Map texture ${file} must be ${size}×${size}.`);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    } finally {
      bitmap.close();
    }
  }));
}

export async function applyTerrainTileset(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  files: readonly string[],
  size: number,
  tileset: MapTileset,
  trailTexture: WebGLTexture | null = null,
  trailFiles: readonly string[] = [],
  trailSize = 64,
  season: MapSeason = 'summer',
): Promise<void> {
  if (tileset === 'retro') {
    for (let layer = 0; layer < RETRO_TERRAIN_LAYER_COUNT; layer++) {
      uploadLayerPixels(gl, texture, layer, size, createRetroTerrainPixels(layer, size, season));
    }
    for (let mask = 0; mask < RETRO_ROAD_LAYER_COUNT; mask++) {
      uploadLayerPixels(gl, texture, RETRO_ROAD_LAYER_START + mask, size, createRetroRoadPixels(mask, size, false, season));
    }
    if (trailTexture) {
      for (let mask = 0; mask < RETRO_TRAIL_LAYER_COUNT; mask++) {
        uploadLayerPixels(gl, trailTexture, mask, trailSize, createRetroRoadPixels(mask, trailSize, true, season));
      }
    }
  } else {
    await uploadClassicLayers(gl, texture, files, size, RETRO_TERRAIN_LAYER_COUNT + RETRO_ROAD_LAYER_COUNT);
    if (trailTexture) {
      await uploadClassicLayers(gl, trailTexture, trailFiles, trailSize, RETRO_TRAIL_LAYER_COUNT);
    }
  }

  for (let i = 0; i < RETRO_WALL_PAD_LAYER_COUNT; i++) {
    const layer = RETRO_WALL_PAD_LAYER_START + i;
    uploadLayerPixels(gl, texture, layer, size, createRetroWallPadPixels(layer, size, tileset === 'classic'));
  }

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  if (trailTexture) {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, trailTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
}
