// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";
import { builtMaterial, STONES } from "./roadside.ts";
import { ROAD_WIDTH_M, type Stretch, type World } from "../world/generate.ts";

const HALF_M = ROAD_WIDTH_M / 2;
const [PAINT, VERGE, WALL] = [new Color(0xe9e9e4), new Color(0x8a8264), new Color(0x97918a)];
const VERGE_M = 0.8;
/** Metres above the road, the same everywhere or for each sample. */
type Up = number | ((i: number) => number);
export const roadsideMaterial = () => builtMaterial(DoubleSide);

/** Draws one stretch of road: the tarmac, and in one other mesh its sides, its lines, and walls where the land is lower. */
export function roadMeshes({ road, land }: World, { from, to }: Stretch, tarmac: MeshLambertMaterial, painted: MeshLambertMaterial): Mesh[] {
  const { drawn } = road;
  // Numbers on the graphics card are not exact far from 0, so each stretch counts from its own first place.
  const origin = drawn[from]!;
  const shape = () => ({ positions: [] as number[], normals: [] as number[], colors: [] as number[], places: [] as number[], surfaces: [] as number[], indices: [] as number[] });
  /** Adds a strip along the road, from `left` to `right` of its middle, at heights above it. A wall `faces` left (-1) or right (1). */
  const strip = (into: ReturnType<typeof shape>, left: number, leftUp: Up, right: number, rightUp: Up, color?: Color, isShown = (_: number) => true, faces = 0) => {
    const first = into.positions.length / 3;
    for (let i = from; i <= to; i++) {
      const sample = drawn[i % drawn.length]!;
      const [sin, cos] = [Math.sin(sample.heading), Math.cos(sample.heading)];
      const rise = sample.gradientPercent / 100;
      const size = Math.hypot(1, rise);
      for (const [side, up] of [[left, leftUp], [right, rightUp]] as const) {
        const upM = typeof up === "number" ? up : up(i);
        into.positions.push(sample.east + sin * side - origin.east, sample.height + upM - origin.height, -(sample.north - cos * side - origin.north));
        if (faces) into.normals.push(faces * sin, 0, faces * cos);
        else into.normals.push((-rise * cos) / size, 1 / size, (rise * sin) / size);
        into.places.push(side, i < drawn.length ? sample.distanceM : road.lengthM);
        into.surfaces.push(sample.distanceM % 1000, sample.height + upM, faces ? STONES : 0);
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
  strip(rest, -HALF_M - VERGE_M, -VERGE_M, -HALF_M, 0, VERGE); // the sides, down into the land
  strip(rest, HALF_M, 0, HALF_M + VERGE_M, -VERGE_M, VERGE);
  for (const faces of [-1, 1]) {
    const side = faces * (HALF_M + VERGE_M);
    /** How far the land beside the road is below it. */
    const landUp = (i: number) => {
      const { east, north, heading, height } = drawn[i % drawn.length]!;
      return land.heightAt(east + Math.sin(heading) * side, north - Math.cos(heading) * side) - height;
    };
    const foot = (i: number) => Math.min(-VERGE_M, landUp(i) - 0.7);
    const [first, second] = faces < 0 ? [foot, -VERGE_M] : [-VERGE_M, foot]; // so that the front is outside
    strip(rest, side, first, side, second, WALL, (i) => Math.min(landUp(i), landUp(i + 1)) < -VERGE_M, faces);
  }
  strip(rest, -0.08, 0.03, 0.08, 0.03, PAINT, (i) => i % 3 === 0);
  strip(rest, -HALF_M + 0.2, 0.03, -HALF_M + 0.35, 0.03, PAINT);
  strip(rest, HALF_M - 0.35, 0.03, HALF_M - 0.2, 0.03, PAINT);
  return [[surface, tarmac], [rest, painted]].flatMap(([made, material]) => {
    const { positions, normals, colors, places, surfaces, indices } = made as ReturnType<typeof shape>;
    if (indices.length === 0) return [];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    if (colors.length > 0) {
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      geometry.setAttribute("surface", new Float32BufferAttribute(surfaces, 3));
    }
    else geometry.setAttribute("road", new Float32BufferAttribute(places, 2));
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry, material as MeshLambertMaterial);
    mesh.position.set(origin.east, origin.height, -origin.north);
    mesh.receiveShadow = true;
    return [mesh];
  });
}
