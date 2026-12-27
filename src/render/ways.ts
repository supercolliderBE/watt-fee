// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3, type Material } from "three";
import type { World } from "../world/generate.ts";
import { CELL_M } from "../world/land.ts";
import { alongLand, type Flat } from "../world/shapes.ts";
import type { Span } from "../world/spans.ts";
import { Ways, type PlacedWay } from "../world/ways.ts";
import { DECK_M, TUBE, TUNNEL_HALF_M, TUNNEL_HIGH_M } from "./road-mesh.ts";
import { Faces, PLAIN, STONES } from "./roadside.ts";

const COLORS = { street: new Color(0x5b5c5f), track: new Color(0xa3906b), path: new Color(0xb9a987), water: new Color(0x4f7f95) };
const STONE = new Color(0xaaa397);
const ABOVE_LAND_M = 0.03;
const RAIL_M = 0.9;
const PILLARS_FROM_M = 30; // shorter bridges have none
const PILLARS_APART_M = 20;

/** The side roads and rivers of one stretch, lying on the land. */
export function wayMeshes(world: World, stretch: number, origin: Flat, dry: Material, wet: Material): Mesh[] {
  const { ways, land } = world;
  const lines = ways?.lines(stretch, land) ?? [];
  return [false, true].flatMap((isWater) => {
    const [positions, colors, normals]: [number[], number[], number[]] = [[], [], []];
    for (const way of lines) {
      if ((way.kind === "water") !== isWater || way.isBridge) continue;
      const color = COLORS[way.kind];
      const edges = edgesOf(way);
      for (let i = 1; i < edges.length; i++) {
        const [a, b] = [edges[i - 1]!, edges[i]!];
        for (const part of alongLand([a.right, b.right, b.left, a.left], CELL_M)) {
          const places = part.map((place) => [place.east - origin.east, (isWater ? land.heightAt(place.east, place.north) : ways!.heightAt(place, land)) + ABOVE_LAND_M, origin.north - place.north]);
          for (let k = 2; k < places.length; k++) {
            for (const place of [places[0]!, places[k - 1]!, places[k]!]) {
              positions.push(...place);
              colors.push(color.r, color.g, color.b);
              normals.push(0, 1, 0);
            }
          }
        }
      }
    }
    if (positions.length === 0) return [];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const count = positions.length / 3;
    if (isWater) geometry.setAttribute("water", new Float32BufferAttribute(new Float32Array(count).fill(1), 1));
    else geometry.setAttribute("surface", new Float32BufferAttribute(new Float32Array(count * 3), 3)); // plain
    const mesh = new Mesh(geometry, isWater ? wet : dry);
    mesh.position.set(origin.east, 0, -origin.north);
    mesh.receiveShadow = true;
    return [mesh];
  });
}

/** Both sides of a way. */
function edgesOf({ line, widthM }: PlacedWay): { left: Flat; right: Flat }[] {
  return line.map(({ east, north }, i) => {
    const [before, after] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const heading = Math.atan2(after.north - before.north, after.east - before.east);
    const [x, y] = [(-Math.sin(heading) * widthM) / 2, (Math.cos(heading) * widthM) / 2];
    return { left: { east: east + x, north: north + y }, right: { east: east - x, north: north - y } };
  });
}

/** What is built of stone in one stretch: other bridges, pillars below our own, and the ends of tunnels. */
export function stoneworks(world: World, stretch: number, from: number, to: number, origin: Flat, material: Material): Mesh[] {
  const { ways, land, spans, road } = world;
  if (!ways || !spans) return [];
  const faces = new Faces();
  let isEmpty = true;
  const at = ({ east, north }: Flat, height: number) => new Vector3(east - origin.east, height, origin.north - north);
  for (const way of ways.lines(stretch, land)) {
    if (!way.isBridge) continue;
    isEmpty = false;
    const [edges, deck] = [edgesOf(way), Ways.deck(way, land)];
    for (let i = 1; i < edges.length; i++) {
      const [a, b, low, high] = [edges[i - 1]!, edges[i]!, deck[i - 1]!, deck[i]!];
      faces.face([at(a.right, low), at(b.right, high), at(b.left, high), at(a.left, low)], COLORS[way.kind], PLAIN);
      const railM = way.widthM > 2 ? RAIL_M : 0.5;
      faces.face([at(a.right, low - 0.7), at(b.right, high - 0.7), at(b.right, high + railM), at(a.right, low + railM)], STONE, STONES);
      faces.face([at(b.left, high - 0.7), at(a.left, low - 0.7), at(a.left, low + railM), at(b.left, high + railM)], STONE, STONES);
      faces.face([at(b.right, high - 0.7), at(a.right, low - 0.7), at(a.left, low - 0.7), at(b.left, high - 0.7)], STONE, PLAIN);
    }
  }
  const beside = (i: number, right: number, ahead = 0): Flat => {
    const { east, north, heading } = road.drawn[i]!;
    return { east: east + Math.sin(heading) * right + Math.cos(heading) * ahead, north: north - Math.cos(heading) * right + Math.sin(heading) * ahead };
  };
  for (const span of spans.all) {
    if (road.drawn[span.from]!.isRepeat && road.drawn[span.to]!.isRepeat) continue;
    const isHere = (i: number) => i >= from && i < to;
    if (span.kind === "tunnel") {
      for (const end of [span.from, span.to]) {
        if (!isHere(end)) continue;
        isEmpty = false;
        portal(faces, (right, up) => at(beside(end, right), road.drawn[end]!.height + up), end === span.from);
      }
    } else if (span.lengthM >= PILLARS_FROM_M) {
      const count = Math.floor(span.lengthM / PILLARS_APART_M);
      for (let k = 1; k <= count; k++) {
        const i = Math.round(span.from + ((span.to - span.from) * k) / (count + 1));
        if (!isHere(i)) continue;
        isEmpty = false;
        const corners: Flat[] = [[-3, -0.7], [3, -0.7], [3, 0.7], [-3, 0.7]].map(([right, ahead]) => beside(i, right!, ahead));
        const top = road.drawn[i]!.height - DECK_M;
        const foot = Math.min(...corners.map(({ east, north }) => land.heightAt(east, north))) - 0.5;
        corners.forEach((a, c) => {
          const b = corners[(c + 1) % 4]!;
          faces.face([at(a, foot), at(b, foot), at(b, top), at(a, top)], STONE, STONES);
        });
      }
    }
  }
  if (isEmpty) return [];
  const mesh = new Mesh(faces.build(), material);
  mesh.position.set(origin.east, 0, -origin.north);
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}

/** The wall around the opening of a tunnel. The first end is seen by a rider who comes in. */
function portal(faces: Faces, at: (right: number, up: number) => Vector3, isFirst: boolean): void {
  const [wide, high] = [TUNNEL_HALF_M + 1.2, TUNNEL_HIGH_M + 0.8];
  const outer = TUBE.map(([right, up], i) => (up < 0 ? [Math.sign(right) * wide, -1] : i === 1 || i === TUBE.length - 2 ? [Math.sign(right) * wide, up] : i === 2 || i === TUBE.length - 3 ? [Math.sign(right) * wide, high] : [right, high]) as [number, number]);
  TUBE.slice(1).forEach(([right, up], i) => {
    const corners = [at(...outer[i]!), at(TUBE[i]![0], TUBE[i]![1]), at(right, up), at(...outer[i + 1]!)] as [Vector3, Vector3, Vector3, Vector3];
    faces.face(isFirst ? corners : [corners[3], corners[2], corners[1], corners[0]], STONE, STONES);
  });
}

/** Land that is taken away because it would go through a tunnel: inside four corners against the clock, and lower than its roof. */
export interface Hole { corners: Flat[]; topM: number }

export function holesFor({ road }: World, span: Span): Hole[] {
  if (span.kind !== "tunnel") return [];
  const beside = ({ east, north, heading }: (typeof road.drawn)[number], right: number) => ({ east: east + Math.sin(heading) * right, north: north - Math.cos(heading) * right });
  return Array.from({ length: span.to - span.from }, (_, k) => {
    const [a, b] = [road.drawn[span.from + k]!, road.drawn[span.from + k + 1]!];
    return {
      corners: [beside(a, TUNNEL_HALF_M), beside(b, TUNNEL_HALF_M), beside(b, -TUNNEL_HALF_M), beside(a, -TUNNEL_HALF_M)],
      topM: Math.min(a.height, b.height) + TUNNEL_HIGH_M - 0.1,
    };
  });
}
