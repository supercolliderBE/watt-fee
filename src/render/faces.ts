// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Float32BufferAttribute, Vector3, type Color } from "three";
import { PLAIN } from "./made-of.ts";

/** Collects flat surfaces. */
export class Faces {
  private positions: number[] = [];
  private colors: number[] = [];
  private surfaces: number[] = [];
  /** Added to all places. */
  origin = new Vector3();

  /**
   * A flat surface, with its corners against the clock as seen from outside. The first two are its bottom edge.
   * With `columns`, it is counted in columns of windows across, instead of metres. `topColor` is for the other corners.
   */
  face(corners: Vector3[], color: Color, made = PLAIN, columns?: { count: number; first: number }, topColor = color): void {
    const [a, b] = corners as [Vector3, Vector3];
    const across = b.clone().sub(a).normalize();
    const [scale, first] = columns ? [columns.count / b.distanceTo(a), columns.first] : [1, 20];
    const up = across.clone().cross(corners[2]!.clone().sub(a)).normalize().cross(across);
    for (let i = 2; i < corners.length; i++) {
      for (const corner of [a, corners[i - 1]!, corners[i]!]) {
        const from = corner.clone().sub(a);
        this.positions.push(corner.x + this.origin.x, corner.y + this.origin.y, corner.z + this.origin.z);
        this.colors.push(...(corners.indexOf(corner) > 1 ? topColor : color).toArray());
        this.surfaces.push(from.dot(across) * scale + first, from.dot(up) + a.y, made);
      }
    }
  }

  /** A box, given by the middle of its bottom. */
  box(x: number, y: number, z: number, long: number, high: number, deep: number, color: Color, made = PLAIN): void {
    const at = (a: number, b: number, c: number) => new Vector3(x + (a * long) / 2, y + b * high, z + (c * deep) / 2);
    for (const [a, c] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      // Left and right as seen from outside.
      const corner = (side: number, b: number) => at(a + side * c, b, c - side * a);
      this.face([corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)], color, made);
    }
    this.face([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], color, made);
    this.face([at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1)], color, made);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("surface", new Float32BufferAttribute(this.surfaces, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}
