/**
 * @file Draws the current player-room marker through the room texture shader.
 */
// --- Logic Section ---

import type { WebGLProgramWithUniforms } from './webglProgram';
import { L256, TEX } from './vendor/textures';
import { WHITE, withAlpha } from './vendor/palette';
import { ROOM_VISITED } from './roomExploration';

const PLAYER_COLOR = withAlpha(WHITE, 0.65);
const instances = new WeakMap<WebGLBuffer, Int32Array>();

export function drawPlayerMarker(
  gl: WebGL2RenderingContext,
  roomProgram: WebGLProgramWithUniforms,
  vao: WebGLVertexArrayObject,
  buffer: WebGLBuffer,
  textures: readonly (WebGLTexture | null)[],
  player: { x: number; y: number; z: number },
): void {
  const x = Math.round(player.x), y = Math.round(player.y), z = Math.round(player.z);
  const instance = instances.get(buffer);
  gl.bindVertexArray(vao);
  if (!instance) {
    const initial = new Int32Array([x, y, z, L256.charRoomSel | (ROOM_VISITED << 12)]);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, initial, gl.DYNAMIC_DRAW);
    gl.vertexAttribIPointer(0, 4, gl.INT, 16, 0);
    instances.set(buffer, initial);
  } else if (instance[0] !== x || instance[1] !== y || instance[2] !== z) {
    instance[0] = x;
    instance[1] = y;
    instance[2] = z;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instance);
  }
  gl.useProgram(roomProgram.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, textures[TEX.A256]);
  gl.uniform1i(roomProgram.uniforms.get('uTex') ?? null, 0);
  gl.uniform4fv(roomProgram.uniforms.get('uColor') ?? null, PLAYER_COLOR);
  gl.uniform1i(roomProgram.uniforms.get('uWhite') ?? null, 0);
  gl.uniform1f(roomProgram.uniforms.get('uBrightness') ?? null, 1);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
}
