// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3, type Material, type Texture } from "three";
import type { World } from "../world/generate.ts";
import { fallAlong } from "../world/fall.ts";
import { CELL_M } from "../world/land.ts";
import { alongLand, type Flat } from "../world/shapes.ts";
import type { Span } from "../world/spans.ts";
import { Ways, type PlacedWay } from "../world/ways.ts";
import { lampLit } from "./lamps.ts";
import { DECK_M, PARAPET, TUBE, TUNNEL_HALF_M, TUNNEL_HIGH_M } from "./road-mesh.ts";
import { PLAIN, STONES } from "./made-of.ts";
import { Faces } from "./faces.ts";
import { extend, SPOTS } from "./shading.ts";
import { weathered } from "./weathered.ts";

const COLORS = { street: new Color(0x5b5c5f), track: new Color(0xa3906b), path: new Color(0xb9a987), water: new Color(0x4f7f95) };
const [STONE, CAP] = [new Color(0xaaa397), new Color(0xc2bcb0)];
/** A path in a town is a paved street without cars. */
const PAVED_PATH = new Color(0xa09b92);
const ABOVE_LAND_M = 0.03;
const RAIL_M = 0.9;
const PILLARS_FROM_M = 30; // shorter bridges have none
const PILLARS_APART_M = 20;

/** The side roads and rivers of one stretch, lying on the land. Made in small parts. */
export function* wayMeshes(world: World, stretch: number, origin: Flat, dry: Material, wet: Material): Generator<void, Mesh[]> {
  const { ways, land } = world;
  const lines = ways?.lines(stretch, land) ?? [];
  const meshes: Mesh[] = [];
  for (const isWater of [false, true]) {
    const [positions, colors, normals, places]: [number[], number[], number[], number[]] = [[], [], [], []];
    // Where they cross, the later one is on top.
    const order = ["path", "track", "street", "water"];
    for (const way of lines.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
      if ((way.kind === "water") !== isWater || way.isBridge) continue;
      const middle = way.line[way.line.length >> 1]!;
      const color = way.kind === "path" && land.town.has(middle.east, middle.north) ? PAVED_PATH : COLORS[way.kind];
      const half = way.widthM / 2;
      const falls = isWater ? fallAlong(way.line, (east, north) => land.heightAt(east, north)) : undefined;
      const edges = edgesOf(way).map(({ left, right }, i) => {
        const same = { shown: way.line[i]!.isEnd ? 0 : 1, alongM: 0, steep: 0, ...falls?.[i] };
        return { left: { ...left, side: -half, ...same }, right: { ...right, side: half, ...same } };
      });
      for (let i = 1; i < edges.length; i++) {
        if (i % 8 === 0) yield;
        const [a, b] = [edges[i - 1]!, edges[i]!];
        for (const [p, q, r] of [[a.right, b.right, b.left], [a.right, b.left, a.left]] as const) {
          const size = (q.east - p.east) * (r.north - p.north) - (r.east - p.east) * (q.north - p.north);
          if (size < 1e-6) continue; // the inside of a sharp corner
          for (const part of alongLand([p, q, r], CELL_M)) {
            const corners = part.map((place) => {
              const { east, north } = place;
              const v = ((east - p.east) * (r.north - p.north) - (r.east - p.east) * (north - p.north)) / size;
              const w = ((q.east - p.east) * (north - p.north) - (east - p.east) * (q.north - p.north)) / size;
              const mix = (key: "side" | "shown" | "alongM" | "steep") => p[key] * (1 - v - w) + q[key] * v + r[key] * w;
              const height = isWater ? land.heightAt(east, north) : ways!.heightAt(place, land);
              // The same light as the land around it.
              const [x, z] = [land.heightAt(east - CELL_M, north) - land.heightAt(east + CELL_M, north), land.heightAt(east, north + CELL_M) - land.heightAt(east, north - CELL_M)];
              const steep = Math.hypot(x, 2 * CELL_M, z);
              return {
                position: [east - origin.east, height + ABOVE_LAND_M, origin.north - north],
                normal: [x / steep, (2 * CELL_M) / steep, z / steep],
                place: isWater ? [mix("side"), half, mix("alongM"), mix("steep")] : [mix("side"), half, mix("shown"), order.indexOf(way.kind)],
              };
            });
            for (let k = 2; k < corners.length; k++) {
              for (const corner of [corners[0]!, corners[k - 1]!, corners[k]!]) {
                positions.push(...corner.position);
                normals.push(...corner.normal);
                places.push(...corner.place);
                colors.push(color.r, color.g, color.b);
              }
            }
          }
        }
      }
    }
    yield;
    if (positions.length === 0) continue;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setAttribute(isWater ? "flow" : "way", new Float32BufferAttribute(places, 4));
    const mesh = new Mesh(geometry, isWater ? wet : dry);
    if (isWater) mesh.renderOrder = -1; // side roads go over it
    mesh.position.set(origin.east, 0, -origin.north);
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

/**
 * Tarmac, or the gravel of a track or path. Grass grows over its edges, and between the wheels of a track. The shape
 * needs an attribute `way`: metres from its middle, half its width, how much of it is there (0 to 1), and 0 for a path,
 * 1 for a track and 2 for a street.
 */
export function wayMaterial(grain: Texture): MeshLambertMaterial {
  return lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false }), { grain: { value: grain } }, {
    common: "attribute vec4 way;\nvarying vec4 vWay;\nvarying vec2 vPlace;",
    begin_vertex: "vWay = way;\nvPlace = vec2(position.x + modelMatrix[3].x, -position.z - modelMatrix[3].z);",
  }, {
    common: `uniform sampler2D grain;\nvarying vec4 vWay;\nvarying vec2 vPlace;\n${SPOTS}`,
    color_fragment: `
      float stones = texture2D(grain, vPlace / 3.7).r - 0.5;
      float larger = texture2D(grain, vec2(vPlace.x * 0.8 - vPlace.y * 0.6, vPlace.x * 0.6 + vPlace.y * 0.8) / 8.3).r - 0.5;
      float uneven = spots(vPlace / 9.0) + 0.6 * spots(vPlace / 2.3 + 30.0);
      bool isStreet = vWay.w > 1.5;
      if (isStreet) {
        float tone = 0.335 + 0.022 * uneven + 0.34 * stones + 0.16 * larger;
        diffuseColor.rgb = pow(max(tone, 0.0) * vec3(1.0, 1.01, 1.03), vec3(2.2));
      } else diffuseColor.rgb *= 1.0 + 0.14 * uneven + 1.3 * stones + 0.8 * larger;
      float soft = fwidth(vWay.x);
      float ragged = 0.16 * spots(vPlace * 1.3) + 0.1 * spots(vPlace * 4.7) + 0.06 * spots(vPlace * 13.0);
      float inside = vWay.y - abs(vWay.x) - 0.2 + ragged * (isStreet ? 0.8 : 1.3);
      diffuseColor.a = smoothstep(-0.1 - soft, 0.12 + soft, inside);
      if (vWay.w > 0.5 && !isStreet) diffuseColor.a *= 1.0 - 0.75 * (1.0 - smoothstep(0.2, 0.5, abs(vWay.x) + ragged));
      diffuseColor.a *= smoothstep(0.1, 0.7, vWay.z + 0.25 * spots(vPlace * 0.9));`,
  })));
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

/** A little further from one edge of a bridge to the other: how thick its walls are. */
function inward(from: Flat, to: Flat): Flat {
  const part = 0.3 / Math.max(1, Math.hypot(to.east - from.east, to.north - from.north));
  return { east: from.east + (to.east - from.east) * part, north: from.north + (to.north - from.north) * part };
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
      for (const [first, last, firstM, lastM] of [[a.right, b.right, low, high], [b.left, a.left, high, low]] as const) {
        const [firstIn, lastIn] = first === a.right ? [inward(first, a.left), inward(last, b.left)] : [inward(first, b.right), inward(last, a.right)];
        faces.face([at(first, firstM - 0.7), at(last, lastM - 0.7), at(last, lastM + railM), at(first, firstM + railM)], STONE, STONES);
        faces.face([at(lastIn, lastM), at(firstIn, firstM), at(firstIn, firstM + railM), at(lastIn, lastM + railM)], STONE, STONES);
        faces.face([at(first, firstM + railM), at(last, lastM + railM), at(lastIn, lastM + railM), at(firstIn, firstM + railM)], CAP, PLAIN);
        // Closed at both ends of the bridge.
        if (i === (first === a.right ? 1 : edges.length - 1)) faces.face([at(firstIn, firstM - 0.7), at(first, firstM - 0.7), at(first, firstM + railM), at(firstIn, firstM + railM)], STONE, STONES);
        if (i === (first === a.right ? edges.length - 1 : 1)) faces.face([at(last, lastM - 0.7), at(lastIn, lastM - 0.7), at(lastIn, lastM + railM), at(last, lastM + railM)], STONE, STONES);
      }
      faces.face([at(b.right, high - 0.7), at(a.right, low - 0.7), at(a.left, low - 0.7), at(b.left, high - 0.7)], STONE, PLAIN);
    }
  }
  const beside = (i: number, right: number, ahead = 0): Flat => {
    const { east, north, heading } = road.drawn[i]!;
    return { east: east + Math.sin(heading) * right + Math.cos(heading) * ahead, north: north - Math.cos(heading) * right + Math.sin(heading) * ahead };
  };
  /** A block on the road, from `foot` to `top`: its corners to the right and ahead of a place, against the clock from above. */
  const block = (i: number, corners: [right: number, ahead: number][], foot: number, top: number, color: Color, made: number) => {
    isEmpty = false;
    const places = corners.map(([right, ahead]) => beside(i, right, ahead));
    places.forEach((a, c) => {
      const b = places[(c + 1) % 4]!;
      faces.face([at(a, foot), at(b, foot), at(b, top), at(a, top)], color, made);
    });
    faces.face(places.map((place) => at(place, top)), color, PLAIN);
  };
  /** A stone post at each end of both walls of a bridge, which also closes the wall. */
  const posts = (i: number) => {
    const { height } = road.drawn[i]!;
    for (const side of [-1, 1]) {
      const lessM = world.street.lessAt(i);
      const [left, right] = [side * (PARAPET.inner - lessM), side * (PARAPET.outer - lessM)].sort((a, b) => a - b) as [number, number];
      const corners = (more: number): [number, number][] => [[left - more, -0.35 - more], [right + more, -0.35 - more], [right + more, 0.35 + more], [left - more, 0.35 + more]];
      block(i, corners(0.08), height - DECK_M - 0.8, height + PARAPET.topM + 0.2, STONE, STONES);
      block(i, corners(0.15), height + PARAPET.topM + 0.2, height + PARAPET.topM + 0.32, CAP, PLAIN);
    }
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
      continue;
    }
    for (const end of [span.from, span.to]) if (isHere(end) && !road.drawn[end]!.isRepeat) posts(end);
    if (span.lengthM >= PILLARS_FROM_M) {
      const count = Math.floor(span.lengthM / PILLARS_APART_M);
      for (let k = 1; k <= count; k++) {
        const i = Math.round(span.from + ((span.to - span.from) * k) / (count + 1));
        if (!isHere(i)) continue;
        const corners: [number, number][] = [[-3, -0.7], [3, -0.7], [3, 0.7], [-3, 0.7]];
        const foot = Math.min(...corners.map(([right, ahead]) => beside(i, right, ahead)).map(({ east, north }) => land.heightAt(east, north))) - 0.5;
        block(i, corners, foot, road.drawn[i]!.height - DECK_M, STONE, STONES);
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
