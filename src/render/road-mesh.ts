// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";
import type { Road } from "../core/route/route.ts";
import { ROAD_WIDTH_M, type Stretch } from "../world/generate.ts";

const HALF_M = ROAD_WIDTH_M / 2;
const [PAINT, VERGE] = [new Color(0xe9e9e4), new Color(0x8a8264)];
export const roadsideMaterial = () => new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });

/** Draws one stretch of road: the tarmac, and in one other mesh its sides and its lines. */
export function roadMeshes(road: Road, { from, to }: Stretch, tarmac: MeshLambertMaterial, painted: MeshLambertMaterial): Mesh[] {
  const { drawn } = road;
  // Numbers on the graphics card are not exact far from 0, so each stretch counts from its own first place.
  const origin = drawn[from]!;
  const shape = () => ({ positions: [] as number[], normals: [] as number[], colors: [] as number[], places: [] as number[], indices: [] as number[] });
  /** Adds a strip along the road, from `left` to `right` of its middle, at heights above it. */
  const strip = (into: ReturnType<typeof shape>, left: number, leftUp: number, right: number, rightUp: number, color?: Color, isShown = (_: number) => true) => {
    const first = into.positions.length / 3;
    for (let i = from; i <= to; i++) {
      const sample = drawn[i % drawn.length]!;
      const [sin, cos] = [Math.sin(sample.heading), Math.cos(sample.heading)];
      const rise = sample.gradientPercent / 100;
      const size = Math.hypot(1, rise);
      for (const [side, up] of [[left, leftUp], [right, rightUp]] as const) {
        into.positions.push(sample.east + sin * side - origin.east, sample.height + up - origin.height, -(sample.north - cos * side - origin.north));
        into.normals.push((-rise * cos) / size, 1 / size, (rise * sin) / size);
        into.places.push(side, i < drawn.length ? sample.distanceM : road.lengthM);
        if (color) into.colors.push(color.r, color.g, color.b);
      }
      if (i === to || !isShown(i)) continue;
      // Where the ride comes back over a road, the road is there already.
      if (sample.isRepeat && drawn[(i + 1) % drawn.length]!.isRepeat) continue;
      const a = first + (i - from) * 2;
      into.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const [surface, rest] = [shape(), shape()];
  strip(surface, -HALF_M, 0, HALF_M, 0);
  strip(rest, -HALF_M - 0.8, -0.8, -HALF_M, 0, VERGE); // the sides, down into the land
  strip(rest, HALF_M, 0, HALF_M + 0.8, -0.8, VERGE);
  strip(rest, -0.08, 0.03, 0.08, 0.03, PAINT, (i) => i % 3 === 0);
  strip(rest, -HALF_M + 0.2, 0.03, -HALF_M + 0.35, 0.03, PAINT);
  strip(rest, HALF_M - 0.35, 0.03, HALF_M - 0.2, 0.03, PAINT);
  return [[surface, tarmac], [rest, painted]].flatMap(([made, material]) => {
    const { positions, normals, colors, places, indices } = made as ReturnType<typeof shape>;
    if (indices.length === 0) return [];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    if (colors.length > 0) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    else geometry.setAttribute("road", new Float32BufferAttribute(places, 2));
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry, material as MeshLambertMaterial);
    mesh.position.set(origin.east, origin.height, -origin.north);
    mesh.receiveShadow = true;
    return [mesh];
  });
}
