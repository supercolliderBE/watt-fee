// SPDX-License-Identifier: AGPL-3.0-or-later
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Color, type Group, type Material } from "three";

/** Where things stand, prepared for drawing. */
export interface Spots {
  /** For each: x, y, z, size × cos, size × sin, size, and a colour. */
  values: Float32Array;
  /** All stand within `radiusM` of this place. */
  x: number;
  z: number;
  radiusM: number;
}
const FIELDS = 9;

export function makeSpots<P extends { east: number; north: number; height: number; sizeM: number; turn: number }>(
  places: readonly P[], colorAt: (place: P, color: Color) => void, color: Color,
): Spots {
  const values = new Float32Array(places.length * FIELDS);
  const [x, z] = [places.reduce((sum, { east }) => sum + east, 0) / places.length, -places.reduce((sum, { north }) => sum + north, 0) / places.length];
  let radiusM = 0;
  places.forEach((place, i) => {
    color.setRGB(1, 1, 1);
    colorAt(place, color);
    const { east, north, height, sizeM, turn } = place;
    radiusM = Math.max(radiusM, Math.hypot(east - x, -north - z));
    values.set([east, height, -north, sizeM * Math.cos(turn), sizeM * Math.sin(turn), sizeM, color.r, color.g, color.b], i * FIELDS);
  });
  return { values, x, z, radiusM };
}

export interface View {
  x: number;
  z: number;
  /** The way the camera looks, seen from above. */
  aheadX: number;
  aheadZ: number;
  /** How wide it sees: metres to one side for each metre ahead. */
  wide: number;
}

const BESIDE_CAMERA_M = 25; // also kept just outside the picture, because crowds are not chosen anew for every picture

/** Many copies of one shape, of which only those that can be seen are drawn. All are in one go, which is fast. */
export class Crowd {
  private mesh: InstancedMesh;
  private group: Group;
  private fromM: number;
  private toM: number;
  /** The part of all places that is used, spread evenly. */
  private part = 1;
  private onlyInView: boolean;
  private shrinks: boolean;
  private varies: boolean;

  constructor(group: Group, shape: BufferGeometry, material: Material, fromM: number, toM: number, { casts = false, receives = false, onlyInView = true, shrinks = false, varies = false } = {}) {
    this.group = group;
    this.fromM = fromM;
    this.toM = toM;
    this.onlyInView = onlyInView;
    this.shrinks = shrinks; // so that they do not appear suddenly at the end of what is drawn
    this.varies = varies; // some are slender, and others wide
    this.mesh = this.makeMesh(shape, material, 64);
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = receives;
  }

  /** Takes effect the next time that it chooses. */
  setReach(fromM: number, toM: number, part = 1): void {
    this.fromM = fromM;
    this.toM = toM;
    this.part = part;
  }

  /** Chooses which to draw. Numbers on the graphics card are not exact far from 0, so they count from a place near the camera. */
  choose(all: readonly Spots[], view: View, originX: number, originZ: number): void {
    const near = all.filter(({ x, z, radiusM }) => Math.hypot(x - view.x, z - view.z) - radiusM < this.toM);
    const total = near.reduce((sum, { values }) => sum + values.length / FIELDS, 0);
    if (total > this.mesh.instanceMatrix.count) this.grow(total);
    const matrices = this.mesh.instanceMatrix.array;
    const colors = this.mesh.instanceColor!.array;
    const [from, to] = [this.fromM ** 2, this.toM ** 2];
    let count = 0;
    for (const { values: spots } of near) {
      for (let i = 0; i < spots.length; i += FIELDS) {
        if (this.part < 1 && ((i / FIELDS) * 0.618034) % 1 >= this.part) continue;
        const [x, z] = [spots[i]!, spots[i + 2]!];
        const [dx, dz] = [x - view.x, z - view.z];
        const squared = dx * dx + dz * dz;
        if (squared < from || squared >= to) continue;
        if (this.onlyInView) {
          const ahead = dx * view.aheadX + dz * view.aheadZ;
          const side = Math.abs(dx * view.aheadZ - dz * view.aheadX);
          if (ahead < -BESIDE_CAMERA_M || side > Math.max(0, ahead) * view.wide + BESIDE_CAMERA_M) continue;
        }
        const part = this.shrinks ? Math.min(1, (1 - Math.sqrt(squared) / this.toM) / 0.15) : 1;
        const [cos, sin, size] = [spots[i + 3]! * part, spots[i + 4]! * part, spots[i + 5]! * part];
        const m = count * 16;
        matrices[m] = cos; matrices[m + 1] = 0; matrices[m + 2] = -sin; matrices[m + 3] = 0;
        matrices[m + 4] = 0; matrices[m + 5] = this.varies ? size * (1 + 0.15 * (spots[i + 3]! / spots[i + 5]!)) : size; matrices[m + 6] = 0; matrices[m + 7] = 0;
        matrices[m + 8] = sin; matrices[m + 9] = 0; matrices[m + 10] = cos; matrices[m + 11] = 0;
        matrices[m + 12] = x - originX; matrices[m + 13] = spots[i + 1]!; matrices[m + 14] = z - originZ; matrices[m + 15] = 1;
        colors[count * 3] = spots[i + 6]!; colors[count * 3 + 1] = spots[i + 7]!; colors[count * 3 + 2] = spots[i + 8]!;
        count++;
      }
    }
    this.mesh.position.set(originX, 0, originZ);
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    for (const [attribute, size] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor!, 3]] as const) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * size);
      attribute.needsUpdate = true;
    }
  }

  /** Until the returned function is called, this is drawn even if nothing is in sight. It is too small to see. */
  showAnyway(): () => void {
    const { mesh } = this;
    const { count, visible } = mesh;
    mesh.count = Math.max(1, count);
    mesh.visible = true;
    return () => void Object.assign(mesh, { count, visible });
  }

  private grow(count: number): void {
    const old = this.mesh;
    this.group.remove(old);
    this.mesh = this.makeMesh(old.geometry, old.material as Material, Math.ceil(count * 1.5));
    this.mesh.castShadow = old.castShadow;
    this.mesh.receiveShadow = old.receiveShadow;
    old.dispose();
  }

  private makeMesh(shape: BufferGeometry, material: Material, room: number): InstancedMesh {
    const mesh = new InstancedMesh(shape, material, room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false; // that was done in choose()
    this.group.add(mesh);
    return mesh;
  }
}
