/** @file Reuse group marker vertices while the camera and marker positions are unchanged. */
import type { FastMapGroupMember } from './model';
import type { FastMapFrame, FastMapView } from './protocol';
import { buildGroupMemberGeometry } from './groupMarkerGeometry';

// --- Worker messages replace member lists. Snapshot the mutable camera and player. ---
export class GroupMarkerBuffer {
  private members?: readonly FastMapGroupMember[];
  private view?: FastMapView;
  private player: FastMapFrame['player'] = null;
  private width = 0;
  private height = 0;
  private count = 0;

  update(gl: WebGL2RenderingContext, buffer: WebGLBuffer, members: readonly FastMapGroupMember[],
    view: FastMapView, player: FastMapFrame['player'], width: number, height: number): number {
    const old = this.view;
    if (old && members === this.members && old.x === view.x && old.y === view.y &&
      old.zoom === view.zoom && old.layer === view.layer && this.width === width && this.height === height &&
      this.player?.x === player?.x && this.player?.y === player?.y && this.player?.z === player?.z) {
      return this.count;
    }
    // The player can have an offscreen arrow even without a group.
    const vertices = buildGroupMemberGeometry(members, view, player, width, height);
    if (vertices.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    }
    this.members = members;
    this.view = { ...view };
    this.player = player && { ...player };
    this.width = width;
    this.height = height;
    this.count = vertices.length / 7;
    return this.count;
  }
}
