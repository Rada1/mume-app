/** @file roomSpriteDrawing.test.ts — Configure the no-ride flag independently per tileset. */
import { expect, it, vi } from 'vitest';
import { drawRoomSpriteFlags } from './roomSpriteDrawing';
import { SPRITE_FS } from './vendor/shaders';
import { L128 } from './vendor/textures';

// --- Logic Section ---
it('sets the shader switch for retro and restores it for classic', () => {
    const uniform1i = vi.fn();
    const gl = { useProgram: vi.fn(), uniform4fv: vi.fn(), uniform1i, activeTexture: vi.fn(), bindTexture: vi.fn(), bindVertexArray: vi.fn(), drawArrays: vi.fn() } as unknown as WebGL2RenderingContext;
    const program = { program: {}, uniforms: new Map([['uGrayNoRide', 'flag']]) } as unknown as Parameters<typeof drawRoomSpriteFlags>[1];
    const mesh = { vao: {}, vertexCount: 6 } as unknown as Parameters<typeof drawRoomSpriteFlags>[2];
    const texture = {} as WebGLTexture;
    drawRoomSpriteFlags(gl, program, mesh, texture, new Float32Array(4), new Float32Array(4), undefined, true);
    expect(uniform1i).toHaveBeenCalledWith('flag', 1);
    drawRoomSpriteFlags(gl, program, mesh, texture, new Float32Array(4), new Float32Array(4));
    expect(uniform1i).toHaveBeenCalledWith('flag', 0);
    expect(SPRITE_FS).toContain(`vTc.z - ${L128.noRide}.0`);
});
