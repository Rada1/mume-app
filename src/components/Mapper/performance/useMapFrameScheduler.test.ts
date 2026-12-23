// @vitest-environment jsdom
/** @file Verify canvas events reach the worker within one main-thread frame. */
import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FastMapWorkerClient } from './client';
import { useMapFrameScheduler } from './useMapFrameScheduler';

// --- Worker boundary ---
function setup() {
  const post = vi.fn();
  vi.stubGlobal('Worker', class { postMessage = post; terminate = vi.fn(); });
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('WebGL2RenderingContext', class {});
  const canvas = Object.assign(document.createElement('canvas'), { transferControlToOffscreen: () => ({}) });
  const client = new FastMapWorkerClient(canvas, vi.fn(), vi.fn());
  post.mockClear();
  return { client, canvas, post };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// --- Frame scheduling ---
it('combines wheel, wake, camera and pointer input and sends the newest view on the first frame', () => {
  vi.useFakeTimers();
  const { client, canvas, post } = setup();
  let x = 0;
  const send = vi.fn(() => client.update({
    view: { x, y: 0, layer: 0, zoom: 1 }, player: null, liveRoom: null,
    prediction: null, background: [0, 0, 0], brightness: 1,
  }));
  const ref = { current: canvas };
  const view = renderHook(() => useMapFrameScheduler(ref, send));
  view.result.current();
  for (x = 0; x < 100; x++) {
    canvas.dispatchEvent(new Event('wheel'));
    window.dispatchEvent(new Event('mume-mapper-wake'));
    window.dispatchEvent(new Event('mume-mapper-camera-change'));
  }
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersToNextFrame();
  expect(send).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0][0]).toMatchObject({ type: 'frame', frame: { view: { x: 100 } } });
  window.dispatchEvent(new Event('mume-mapper-wake'));
  vi.advanceTimersToNextFrame();
  expect(send).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenCalledTimes(1);
  x++;
  window.dispatchEvent(new Event('mume-mapper-wake'));
  vi.advanceTimersToNextFrame();
  expect(post).toHaveBeenCalledTimes(2);
  canvas.dispatchEvent(new Event('wheel'));
  view.unmount();
  window.dispatchEvent(new Event('mume-mapper-camera-change'));
  vi.advanceTimersToNextFrame();
  expect(send).toHaveBeenCalledTimes(3);
  client.dispose();
});

it('skips redundant resizes and group redraws while forwarding edits and removal', () => {
  const { client, post } = setup();
  client.resize(400, 300, 1);
  client.resize(400, 300, 1);
  client.resize(400, 300, 2);
  client.resize(300, 400, 2);
  expect(post).toHaveBeenCalledTimes(3);
  const member = { id: '1', name: 'A', x: 1, y: 0, z: 0, color: 2, isAlly: false };
  client.setGroupMembers([member]);
  client.setGroupMembers([{ ...member }]);
  expect(post).toHaveBeenCalledTimes(4);
  member.x++;
  client.setGroupMembers([member]);
  client.setGroupMembers([{ ...member, isAlly: true }]);
  client.setGroupMembers([]);
  client.setGroupMembers([]);
  expect(post).toHaveBeenCalledTimes(7);
  expect(post.mock.calls[6][0]).toEqual({ type: 'group-members', members: [] });
  client.dispose();
});
