// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, type MeshLambertMaterial } from "three";
import type { Surface } from "../core/route/surface.ts";
import { RING_M, type TurningPlace } from "../core/route/turning-place.ts";
import { ROAD_WIDTH_M } from "../world/generate.ts";
import { PLAIN, STONES } from "./made-of.ts";

const HALF_M = ROAD_WIDTH_M / 2;
const [INNER_M, OUTER_M] = [RING_M - HALF_M, RING_M + HALF_M];
const CORNER_M = 8; // how round the corners are where the road joins
const [CORNER_X, CORNER_Y] = [-Math.sqrt((OUTER_M + CORNER_M) ** 2 - (HALF_M + CORNER_M) ** 2), HALF_M + CORNER_M];
/** From here to the middle of the roundabout, the edges of the road are part of the roundabout. */
export const MOUTH_M = -CORNER_X;
const STEPS = 90;
const [TARMAC_UP_M, PAINT_UP_M, KERB_M] = [0.015, 0.035, 0.14];
const [PAINT, VERGE, KERB] = [new Color(0xe9e9e4), new Color(0x8a8264), new Color(0xc2bcb0)];

/** A corner of a shape, seen from the middle of the roundabout: `x` in the direction in which riders come, `y` to the left of it. */
type Corner = [x: number, y: number, up: number];
const onCircle = (radiusM: number, angle: number, up: number): Corner => [radiusM * Math.cos(angle), radiusM * Math.sin(angle), up];

/** A roundabout, with the last piece of the edges of the road to it. The painted edges of the road stop at `edgesFromM` before the middle. */
export function roundaboutMeshes(turn: TurningPlace, edgesFromM: number, kind: Surface, tarmac: MeshLambertMaterial, painted: MeshLambertMaterial, edge: Color | undefined): Mesh[] {
  const [cos, sin] = [Math.cos(turn.heading), Math.sin(turn.heading)];
  const shape = () => ({ positions: [] as number[], normals: [] as number[], colors: [] as number[], places: [] as number[], surfaces: [] as number[] });
  const [surface, rest] = [shape(), shape()];
  /** Adds a triangle. Its front is where `normal` points. */
  const triangle = (into: typeof surface, corners: [Corner, Corner, Corner], normal: Corner, each: (corner: number) => void) => {
    const [a, b, c] = corners;
    const across = (i: number, j: number) => (b[i]! - a[i]!) * (c[j]! - a[j]!) - (b[j]! - a[j]!) * (c[i]! - a[i]!);
    const isFront = across(1, 2) * normal[0] + across(2, 0) * normal[1] + across(0, 1) * normal[2] > 0;
    for (const i of isFront ? [0, 1, 2] : [0, 2, 1]) {
      const [x, y, up] = corners[i]!;
      into.positions.push(x * cos - y * sin, up, -(x * sin + y * cos));
      into.normals.push(normal[0] * cos - normal[1] * sin, normal[2], -(normal[0] * sin + normal[1] * cos));
      each(i);
    }
  };
  /** `places` are metres across and along the road. */
  const road = (corners: [Corner, Corner, Corner], places: [number, number][]) => triangle(surface, corners, [0, 0, 1], (i) => {
    const [across, along] = places[i]!;
    surface.places.push(across, along + 1000, HALF_M);
    surface.surfaces.push(Number(kind === "gravel"), Number(kind === "cobbles"), along);
  });
  const face = ([a, b, c, d]: [Corner, Corner, Corner, Corner], normal: Corner, color: Color, made = PLAIN) => {
    for (const corners of [[a, b, c], [a, c, d]] as [Corner, Corner, Corner][]) triangle(rest, corners, normal, (i) => {
      const [x, y, up] = corners[i]!;
      rest.colors.push(color.r, color.g, color.b);
      rest.surfaces.push(x + y, up, made);
    });
  };

  for (let i = 0; i < STEPS; i++) {
    // From where the road joins, so that the stones do not have to fit together anywhere else.
    const [from, to] = [i, i + 1].map((step) => Math.PI + (step * 2 * Math.PI) / STEPS) as [number, number];
    const [fromM, toM] = [i, i + 1].map((step) => (step * 2 * Math.PI * RING_M) / STEPS) as [number, number];
    const ring = (inM: number, outM: number, up: number) => [onCircle(inM, from, up), onCircle(outM, from, up), onCircle(outM, to, up), onCircle(inM, to, up)] as [Corner, Corner, Corner, Corner];
    const [a, b, c, d] = ring(INNER_M, OUTER_M, TARMAC_UP_M);
    road([a, b, c], [[-HALF_M, fromM], [HALF_M, fromM], [HALF_M, toM]]);
    road([a, c, d], [[-HALF_M, fromM], [HALF_M, toM], [-HALF_M, toM]]);
    if (kind === "tarmac" && edge) face(ring(INNER_M + 0.2, INNER_M + 0.35, PAINT_UP_M), [0, 0, 1], edge);
    // The island has a low edge of stone.
    const wall = (radiusM: number, low: number, high: number) => [onCircle(radiusM, from, low), onCircle(radiusM, to, low), onCircle(radiusM, to, high), onCircle(radiusM, from, high)] as [Corner, Corner, Corner, Corner];
    const out = (faces: number): Corner => [faces * Math.cos((from + to) / 2), faces * Math.sin((from + to) / 2), 0];
    face(ring(INNER_M - 0.35, INNER_M, KERB_M), [0, 0, 1], KERB, STONES);
    face(wall(INNER_M, 0, KERB_M), out(1), KERB, STONES);
    face(wall(INNER_M - 0.35, -0.5, KERB_M), out(-1), KERB, STONES);
  }

  // The outer edge, from one side of the road all round to the other: places, and the way out from there.
  const meets = Math.atan2(CORNER_Y, CORNER_X); // the angle at which a corner touches the ring
  const corner = Array.from({ length: 13 }, (_, i) => {
    const angle = -Math.PI / 2 + ((meets - Math.PI + Math.PI / 2) * i) / 12;
    return { x: CORNER_X + CORNER_M * Math.cos(angle), y: CORNER_Y + CORNER_M * Math.sin(angle), outX: -Math.cos(angle), outY: -Math.sin(angle) };
  });
  const mirrored = <P extends { y: number; outY: number }>(places: P[]) => places.map((place) => ({ ...place, y: -place.y, outY: -place.outY })).toReversed();
  const around = Array.from({ length: STEPS + 1 }, (_, i) => {
    const angle = meets - (2 * meets * i) / STEPS;
    return { x: OUTER_M * Math.cos(angle), y: OUTER_M * Math.sin(angle), outX: Math.cos(angle), outY: Math.sin(angle) };
  });
  /** The edge of the road before its corner, which may still bend a little. */
  const before = [edgesFromM, (edgesFromM + MOUTH_M) / 2].map((awayM) => {
    const at = turn.link(turn.linkM - awayM);
    const left = at.heading + Math.PI / 2;
    const [east, north] = [at.east + HALF_M * Math.cos(left) - turn.east, at.north + HALF_M * Math.sin(left) - turn.north];
    const right = [at.east - HALF_M * Math.cos(left) - turn.east, at.north - HALF_M * Math.sin(left) - turn.north] as const;
    const seen = ([e, n]: readonly [number, number]) => ({ x: e * cos + n * sin, y: n * cos - e * sin });
    const [outX, outY] = [Math.cos(left - turn.heading), Math.sin(left - turn.heading)];
    return { left: { ...seen([east, north]), outX, outY }, right: { ...seen(right), outX: -outX, outY: -outY } };
  });
  const outline = [...before.map(({ left }) => left), ...corner, ...around.slice(1, -1), ...mirrored(corner), ...before.map(({ right }) => right).toReversed()];
  outline.slice(1).forEach((b, i) => {
    const a = outline[i]!;
    const at = (place: typeof a, outM: number, up: number): Corner => [place.x + place.outX * outM, place.y + place.outY * outM, up];
    if (kind === "tarmac" && edge) face([at(a, -0.35, PAINT_UP_M), at(a, -0.2, PAINT_UP_M), at(b, -0.2, PAINT_UP_M), at(b, -0.35, PAINT_UP_M)], [0, 0, 1], edge);
    if (i >= before.length && i < outline.length - 1 - before.length) face([at(a, 0, TARMAC_UP_M), at(a, 0.8, -0.8), at(b, 0.8, -0.8), at(b, 0, TARMAC_UP_M)], [a.outX * 0.7, a.outY * 0.7, 0.7], VERGE);
  });
  // The tarmac in both corners. It lies a little over that of the road, so that nothing shows between them.
  const overlaps = [{ x: CORNER_X, y: HALF_M - 0.15 }, ...corner];
  for (const side of [-1, 1]) {
    const tip: Corner = [-Math.sqrt(OUTER_M ** 2 - HALF_M ** 2) + 0.15, side * (HALF_M - 0.15), TARMAC_UP_M];
    overlaps.slice(1).forEach((b, i) => {
      const corners = [tip, ...[overlaps[i]!, b].map(({ x, y }): Corner => [x, side * y, TARMAC_UP_M])] as [Corner, Corner, Corner];
      road(corners, corners.map(([x, y]) => [y - side * 5.5, x + 50]));
    });
  }
  // Who comes in has to give way.
  if (kind === "tarmac" && edge) for (let y = -HALF_M + 0.55; y < -0.3; y += 0.85) {
    const at = (radiusM: number, across: number): Corner => [-Math.sqrt(radiusM ** 2 - across ** 2), across * turn.side, PAINT_UP_M];
    face([at(OUTER_M, y), at(OUTER_M + 0.35, y), at(OUTER_M + 0.35, y + 0.5), at(OUTER_M, y + 0.5)], [0, 0, 1], PAINT);
  }

  return [[surface, tarmac] as const, [rest, painted] as const].map(([{ positions, normals, colors, places, surfaces }, material]) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("surface", new Float32BufferAttribute(surfaces, 3));
    if (colors.length > 0) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    else {
      geometry.setAttribute("road", new Float32BufferAttribute(places, 3));
      geometry.setAttribute("roofed", new Float32BufferAttribute(new Float32Array(places.length / 3), 1));
    }
    const mesh = new Mesh(geometry, material);
    mesh.position.set(turn.east, turn.height, -turn.north);
    mesh.receiveShadow = true;
    return mesh;
  });
}
