/**
 * @file Builds and sends the latest camera, player, and room overlay frame.
 */
// --- Logic Section ---

import type { MapCanvasProps } from '../MapCanvas';
import type { FastMapWorkerClient } from './client';
import { snapPixelCamera, toFastMapView } from './cameraAdapter';
import { adaptLiveRoom } from './mapAdapter';
import { mergeRoomExits, preferLiveFlags } from './canvasDataAdapters';
import { createFastMapPrediction } from './predictionPath';
import { GRID_SIZE } from '../mapperUtils';
import { toSearchPoint } from './searchOverlayAdapter';
import type { FastMapBackground } from './mapBackground';
import type { FastMapFrame } from './protocol';

interface CachedOverlayStyle {
  px?: string;
  py?: string;
  tx?: string;
  ty?: string;
}

const overlayStyleCache = new WeakMap<HTMLElement, CachedOverlayStyle>();

function syncCssProp(parent: HTMLElement, cache: CachedOverlayStyle, key: keyof CachedOverlayStyle, prop: string, value: string | undefined): void {
  if (cache[key] === value) return;
  cache[key] = value;
  if (value === undefined) parent.style.removeProperty(prop);
  else parent.style.setProperty(prop, value);
}

function deathRoomPosition(mapProps: MapCanvasProps): { x: number; y: number; z: number } | null {
  const deathRoomId = mapProps.deathRoomId?.trim();
  if (!deathRoomId) return null;
  const id = deathRoomId.replace(/^(?:m_|r_)/i, '');
  const directRoom = mapProps.rooms[`m_${id}`]
    || mapProps.rooms[deathRoomId]
    || mapProps.stableRoomsRef.current[`m_${id}`]
    || mapProps.stableRoomsRef.current[deathRoomId];
  if (directRoom && Number.isFinite(Number(directRoom.x)) && Number.isFinite(Number(directRoom.y))) {
    return { x: Number(directRoom.x), y: -Number(directRoom.y), z: Number(directRoom.z) || 0 };
  }
  const tuple = mapProps.preloadedCoordsRef.current[id] ?? mapProps.preloadedCoordsRef.current[deathRoomId];
  if (tuple && Number.isFinite(Number(tuple[0])) && Number.isFinite(Number(tuple[1]))) {
    return { x: Number(tuple[0]), y: -Number(tuple[1]), z: Number(tuple[2]) || 0 };
  }
  const room = Object.values(mapProps.rooms).find(candidate => String(candidate?.gmcpId ?? '') === id);
  if (room && Number.isFinite(Number(room.x)) && Number.isFinite(Number(room.y))) {
    return { x: Number(room.x), y: -Number(room.y), z: Number(room.z) || 0 };
  }
  return null;
}

export function sendFastMapFrame(
  mapProps: MapCanvasProps,
  canvas: HTMLCanvasElement | null,
  client: FastMapWorkerClient | null,
  background: FastMapBackground,
  size?: { width: number; height: number },
): void {
  if (!canvas || !client) return;
  const camera = mapProps.camera.current as Parameters<typeof snapPixelCamera>[0];
  snapPixelCamera(camera);
  const width = size && size.width > 1
    ? size.width
    : Math.max(1, canvas.clientWidth || canvas.parentElement?.clientWidth || 1);
  const height = size && size.height > 1
    ? size.height
    : Math.max(1, canvas.clientHeight || canvas.parentElement?.clientHeight || 1);
  const rawRoom = mapProps.currentRoomId
    ? mapProps.rooms[mapProps.currentRoomId] || mapProps.stableRoomsRef.current[mapProps.currentRoomId]
    : undefined;
  const tupleId = mapProps.currentRoomId?.replace(/^m_/, '') ?? '';
  const bundledTuple = mapProps.preloadedCoordsRef.current[tupleId];
  const bundledRoomFields = bundledTuple as readonly unknown[] | undefined;
  const player = mapProps.playerPosRef.current || (rawRoom ? { x: rawRoom.x, y: rawRoom.y, z: rawRoom.z } : null);
  const layer = Math.round(mapProps.viewZ ?? player?.z ?? 0);
  const appZoom = Math.max(0.01, camera.zoom || 1);
  const liveRoom = rawRoom
    ? adaptLiveRoom({
      x: rawRoom.x, y: rawRoom.y, z: rawRoom.z, terrain: rawRoom.terrain, exits: mergeRoomExits(rawRoom.exits, bundledTuple?.[4]),
      mobFlags: rawRoom.mapFlagsEdited ? rawRoom.mobFlags ?? [] : preferLiveFlags(rawRoom.mobFlags, bundledTuple?.[7]),
      loadFlags: rawRoom.mapFlagsEdited ? rawRoom.loadFlags ?? [] : preferLiveFlags(rawRoom.loadFlags, bundledTuple?.[8]),
      light: rawRoom.light ?? bundledRoomFields?.[10] as number | string | null | undefined,
      sundeath: rawRoom.sundeath ?? bundledRoomFields?.[11] as number | string | null | undefined,
      align: rawRoom.align ?? bundledRoomFields?.[12] as number | string | null | undefined,
      portable: rawRoom.portable ?? bundledRoomFields?.[13] as number | string | boolean | null | undefined,
      ridable: rawRoom.ridable ?? (typeof bundledRoomFields?.[14] === 'string' || typeof bundledRoomFields?.[14] === 'number' || typeof bundledRoomFields?.[14] === 'boolean' ? bundledRoomFields[14] : undefined),
    })
    : null;
  const predictions = mapProps.clientPredictionsRef?.current ?? [];
  const plannedTargetId = mapProps.walkTargetId ? mapProps.walkPath?.[1] ?? null : null;
  const frame: FastMapFrame = {
    view: { ...toFastMapView({ x: camera.x, y: camera.y, zoom: appZoom }, width, height, layer) },
    player: player ? { x: player.x, y: -player.y, z: player.z } : null,
    deathRoom: deathRoomPosition(mapProps),
    liveRoom,
    prediction: createFastMapPrediction(mapProps.currentRoomId, predictions, mapProps.preMoveRef?.current ?? null, plannedTargetId),
    background,
    brightness: Math.max(50, Math.min(100, mapProps.mapBrightness ?? 50)) / 100,
    tileset: mapProps.mapTileset ?? 'classic',
    season: mapProps.mapSeason ?? 'summer',
  };
  client.update(frame);

  const parent = canvas.parentElement;
  if (parent) {
    let cache = overlayStyleCache.get(parent);
    if (!cache) {
      cache = {};
      overlayStyleCache.set(parent, cache);
    }
    if (player) {
      const playerSx = (player.x * GRID_SIZE + GRID_SIZE / 2 - camera.x) * appZoom;
      const playerSy = (player.y * GRID_SIZE - GRID_SIZE / 2 - camera.y) * appZoom;
      syncCssProp(parent, cache, 'px', '--player-cx', `${Math.round(playerSx)}px`);
      syncCssProp(parent, cache, 'py', '--player-cy', `${Math.round(playerSy)}px`);
    }
    const targetRoomId = mapProps.closestRoomId;
    let tx: string | undefined;
    let ty: string | undefined;
    if (targetRoomId) {
      const targetPoint = toSearchPoint({
        rooms: mapProps.rooms,
        preloaded: mapProps.preloadedCoordsRef.current,
        canonical: mapProps.performanceMapRef?.current ?? null,
      }, targetRoomId);
      if (targetPoint) {
        const targetSx = (targetPoint.x * GRID_SIZE - camera.x) * appZoom;
        const targetSy = (-targetPoint.y * GRID_SIZE - camera.y) * appZoom;
        tx = `${Math.round(targetSx)}px`;
        ty = `${Math.round(targetSy)}px`;
      }
    }
    syncCssProp(parent, cache, 'tx', '--filter-target-cx', tx);
    syncCssProp(parent, cache, 'ty', '--filter-target-cy', ty);
  }
}

export function sendFastMapExploration(mapProps: MapCanvasProps, client: FastMapWorkerClient | null): void {
  if (!client) return;
  const roomIds = new Set(mapProps.exploredRef.current);
  if (mapProps.currentRoomId) roomIds.add(mapProps.currentRoomId);
  client.setExploredRooms([...roomIds], Boolean(mapProps.unveilMap || mapProps.treatMapAsExplored));
}
