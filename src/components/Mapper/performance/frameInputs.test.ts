/** @file Worker input reuse and marker invalidation checks. */
import { expect, it, vi } from 'vitest';
import { sameLiveRoom, sameMapFrame, samePrediction, sameSearchOverlay, writeProjection } from './frameInputs';
import type { FastMapFrame, FastMapSearchOverlay } from './protocol';
import { GroupMarkerBuffer } from './groupMarkerBuffer';
import { drawPlayerMarker } from './playerMarkerDrawing';

// --- Structured clones and changing room data ---
it('recognizes equal room snapshots and catches flag, name and coordinate changes', () => {
  const room = {
    x: 2, y: 3, z: 1, terrain: 4, exitFlags: new Uint16Array([7]),
    doorFlags: new Uint16Array([2]), doorOpen: new Uint8Array([1]), doorNames: new Map([[0, 'gate']]),
  };
  expect(sameLiveRoom(room, structuredClone(room))).toBe(true);
  for (const change of [
    { x: 3 }, { z: 0 }, { terrain: 3 }, { mobFlags: 5 }, { loadFlags: 2 }, { ridable: 1 },
    { exitFlags: new Uint16Array([7, 0]) }, { doorFlags: new Uint16Array([1]) },
    { doorOpen: new Uint8Array([0]) }, { doorNames: new Map([[0, 'arch']]) },
    { doorNames: new Map([[1, 'gate']]) },
  ]) expect(sameLiveRoom(room, { ...room, ...change })).toBe(false);
  expect(sameLiveRoom(room, null)).toBe(false);
});

it('updates routes when steps or the resolved first target change', () => {
  const route = { roomId: '3', directions: ['n', 's'], firstTargetId: '4' };
  expect(samePrediction(route, structuredClone(route))).toBe(true);
  expect(samePrediction(route, { ...route, firstTargetId: '8' })).toBe(false);
  expect(samePrediction(route, { ...route, directions: ['s', 'n'] })).toBe(false);
  expect(samePrediction(route, null)).toBe(false);
  expect(samePrediction(undefined, null)).toBe(false);
});

// --- Main-thread map snapshots ---
it('ignores unchanged frames without dropping visible camera, player, route or style changes', () => {
  const frame: FastMapFrame = {
    view: { x: 1, y: 2, zoom: 1, layer: 0 }, player: { x: 1, y: 2, z: 0 },
    background: [0, 0, 0], brightness: 1, tileset: 'retro', season: 'winter',
    liveRoom: { x: 1, y: 2, z: 0, terrain: 4, exitFlags: new Uint16Array([1]) },
    prediction: null, deathRoom: null,
  };
  expect(sameMapFrame(frame, structuredClone(frame))).toBe(true);
  const changes: Partial<FastMapFrame>[] = [
    { view: { ...frame.view, zoom: 1.1 } }, { view: { ...frame.view, layer: 1 } },
    { player: null }, { deathRoom: { x: 1, y: 2, z: 0 } }, { background: [0, 0, 1] },
    { brightness: .75 }, { season: 'summer' }, { tileset: 'classic' }, { liveRoom: null },
    { prediction: { roomId: '3', directions: ['n'], firstTargetId: null } },
  ];
  for (const change of changes) expect(sameMapFrame(frame, { ...frame, ...change })).toBe(false);
});

it('keeps search path breaks, highlights and colors distinct', () => {
  const point = { x: 1, y: 2, z: 0 };
  const overlay: FastMapSearchOverlay = {
    matches: [point], path: [point, null], hovered: null, hoveredRoom: null,
    target: point, selectedRoom: null, color: [0, 0, 1],
  };
  expect(sameSearchOverlay(overlay, structuredClone(overlay))).toBe(true);
  const changes: Partial<FastMapSearchOverlay>[] = [
    { matches: [] }, { path: [null, point] }, { hovered: point }, { hoveredRoom: point },
    { target: null }, { selectedRoom: point }, { color: [0, 1, 0] },
  ];
  for (const change of changes) expect(sameSearchOverlay(overlay, { ...overlay, ...change })).toBe(false);
});

// --- Marker uploads ---
it('reuses the GPU buffer until the view, dimensions, player or group changes', () => {
  const buffer = new GroupMarkerBuffer();
  const upload = vi.fn();
  const gl = { bindBuffer: vi.fn(), bufferData: upload } as unknown as WebGL2RenderingContext;
  const target = {} as WebGLBuffer;
  const view = { x: 0, y: 0, zoom: 1, layer: 0 };
  const player = { x: 0, y: 0, z: 0 };
  const members = [{ id: '1', name: 'A', color: 0xffffff, x: 1, y: 0, z: 0 }];
  const draw = (width = 360) => buffer.update(gl, target, members, view, player, width, 500);
  const count = draw();
  expect(count).toBeGreaterThan(0);
  expect(draw()).toBe(count);
  expect(upload).toHaveBeenCalledTimes(1);
  view.x++;
  draw();
  view.zoom = 2;
  draw();
  player.x++;
  draw();
  draw(700);
  expect(upload).toHaveBeenCalledTimes(5);
  view.layer = 1;
  expect(draw()).toBe(0);
  view.layer = 0;
  expect(buffer.update(gl, target, [], view, player, 360, 500)).toBe(0);
  player.x = 100;
  expect(buffer.update(gl, target, [], view, player, 360, 500)).toBeGreaterThan(0);
  const projection = new Float32Array(4);
  expect(writeProjection(projection, view, 528, 264)).toBe(projection);
  expect([...projection]).toEqual([1, 0, 20, 40]);
});

it('draws the player every frame and uploads only when the rounded room changes', () => {
  const calls = {
    bindVertexArray: vi.fn(), bindBuffer: vi.fn(), bufferData: vi.fn(), bufferSubData: vi.fn(),
    vertexAttribIPointer: vi.fn(), useProgram: vi.fn(), activeTexture: vi.fn(), bindTexture: vi.fn(),
    uniform1i: vi.fn(), uniform4fv: vi.fn(), uniform1f: vi.fn(), drawArraysInstanced: vi.fn(),
  };
  const gl = calls as unknown as WebGL2RenderingContext;
  const program = { program: {} as WebGLProgram, uniforms: new Map<string, WebGLUniformLocation>() };
  const vao = {} as WebGLVertexArrayObject;
  const buffer = {} as WebGLBuffer;
  for (const x of [1, 1, 1.2, 2, 2]) drawPlayerMarker(gl, program, vao, buffer, [], { x, y: 1, z: 0 });
  expect(calls.bufferData).toHaveBeenCalledTimes(1);
  expect(calls.bufferSubData).toHaveBeenCalledTimes(1);
  expect(calls.drawArraysInstanced).toHaveBeenCalledTimes(5);
});
