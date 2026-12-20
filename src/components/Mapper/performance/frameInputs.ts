/** @file Compare structured-cloned worker input without serializing every frame. */
import type { FastRoomOverlay } from './model';
import type { FastMapPrediction, FastMapView } from './protocol';

// --- Frame data is immutable after posting to the worker ---
function equalItems<T>(a?: ArrayLike<T>, b?: ArrayLike<T>) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function sameLiveRoom(a: FastRoomOverlay | null, b: FastRoomOverlay | null) {
  if (a === b) return true;
  if (!a || !b || a.x !== b.x || a.y !== b.y || a.z !== b.z || a.terrain !== b.terrain ||
    a.light !== b.light || a.sundeath !== b.sundeath || a.align !== b.align || a.portable !== b.portable ||
    a.mobFlags !== b.mobFlags || a.loadFlags !== b.loadFlags || a.ridable !== b.ridable ||
    !equalItems(a.exitFlags, b.exitFlags) || !equalItems(a.doorFlags, b.doorFlags) ||
    !equalItems(a.doorOpen, b.doorOpen) || a.doorNames?.size !== b.doorNames?.size) return false;
  if (a.doorNames) {
    for (const [slot, name] of a.doorNames) if (b.doorNames?.get(slot) !== name) return false;
  }
  return true;
}

export function samePrediction(a: FastMapPrediction | null | undefined, b: FastMapPrediction | null) {
  return a === b || Boolean(a && b && a.roomId === b.roomId &&
    a.firstTargetId === b.firstTargetId && equalItems(a.directions, b.directions));
}

// --- Uniform storage belongs to one renderer ---
export function writeProjection(out: Float32Array, view: FastMapView, width: number, height: number) {
  out[0] = view.x;
  out[1] = view.y;
  out[2] = (5280 * view.zoom) / Math.max(1, width);
  out[3] = (5280 * view.zoom) / Math.max(1, height);
  return out;
}
