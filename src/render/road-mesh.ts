// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";
import { MOUTH_M } from "./roundabout.ts";
import { KERB, PAINTED, SETTS, SLABS, STONES } from "./made-of.ts";
import type { Line, RoadStyle } from "./road-style.ts";
import { builtMaterial } from "./roadside.ts";
import { between, type RoadPoint, turnBetween } from "../core/route/route.ts";
import { surfaceAt } from "../core/route/surface.ts";
import { VERGE_OVER_M, VERGE_WIDE_M } from "./verge.ts";
import { noise } from "../world/random.ts";
import { ROAD_WIDTH_M, type Stretch, type World } from "../world/generate.ts";
import type { Span } from "../world/spans.ts";

const HALF_M = ROAD_WIDTH_M / 2;
const [VERGE, WALL] = [new Color(0x8a8264), new Color(0x97918a)];
const VERGE_M = 0.8;
/** In a town, from the middle of a road of the usual width: a kerb, a pavement up to where buildings begin, and its side down into the land. */
const PAVEMENT = { outerM: 6.1, downM: 6.3, upM: 0.12, color: new Color(0xb3aea4), kerb: new Color(0xc9c5bb) };
/** In a narrow street: small stones, a kerb of blue stone, and a row of small stones along it. */
const OLD_PAVEMENT = { lowestM: -2.2, /* walls of gardens hold it up */ color: new Color(0x9c968b), kerb: new Color(0x8f9397), gutterM: 0.26 };
const [STONE, PAVING, ROCK, LAMP] = [new Color(0xaaa397), new Color(0xc2bcb0), new Color(0x5f5a53), new Color(5, 4.4, 3.2)];
const NEAR_M = 512; // a whole number of rows of cobbles
export const DECK_M = 1.1; // how thick a bridge is
export const [TUNNEL_HALF_M, TUNNEL_HIGH_M] = [5.3, 6.7]; // outside
/** The low walls of a bridge: from and to the middle of the road, and above it. */
export const PARAPET = { inner: HALF_M + 0.35, outer: HALF_M + VERGE_M, topM: 0.95 };
/** The inside of a tunnel, from left to right: beside the middle of the road, and above it. */
export const TUBE = [[-4.3, -0.9], [-4.3, 3.2], [-3.3, 4.9], [-1.4, 5.8], [1.4, 5.8], [3.3, 4.9], [4.3, 3.2], [4.3, -0.9]] as const;
/** Metres above the road, the same everywhere or for each place. */
type Up = number | ((place: RoadPoint, width: number) => number);
/** A bend is drawn in straight pieces that turn no more than this, in radians: too little to see. */
const PIECE_TURN = 0.05;
const [PIECES, STREET_PIECES] = [3, 6]; // between two samples: no edge of a road is quite straight, least of all in an old street
const LINES = { middleFromM: 5.5, edgeFromM: 5.9 }; // on a road that is at least this wide
const STEADY_M = 10; // from the ends of a road, where its edges have to fit what comes next
const ROUND_M = 2; // from the sharpest place of a turn on the spot, to the middle of the round piece that fills it
const TIGHT_TURN = 0.6; // from one sample to the next, in radians. In wider bends, the road has room for all of its width

/** How much of its width a road can have between two samples, on the left and on the right. On the inside of a very tight hairpin it would fold over itself. */
function roomBetween(a: RoadPoint, b: RoadPoint): [left: number, right: number] {
  const turn = turnBetween(a, b);
  if (Math.abs(turn) < TIGHT_TURN) return [1, 1];
  const places = Array.from({ length: 9 }, (_, k) => between(a, b, k / 8));
  const shortestM = Math.min(...places.slice(1).map((place, k) => Math.hypot(place.east - places[k]!.east, place.north - places[k]!.north)));
  const room = Math.min(1, (0.85 * shortestM) / (Math.abs(turn) / 8) / HALF_M);
  return turn > 0 ? [room, 1] : [1, room];
}
export const roadsideMaterial = () => builtMaterial(DoubleSide);

type AddStrip = (left: number, leftUp: Up, right: number, rightUp: Up, color?: Color, isShown?: (i: number) => boolean, faces?: number, faceUp?: number, made?: number) => void;

/** From the edge of the road: a low wall on both sides, and a thick floor. */
function bridge(add: AddStrip, isShown: (i: number) => boolean): void {
  const { inner, outer, topM } = PARAPET;
  for (const side of [-1, 1]) {
    const wall = (at: number, low: number, high: number, faces: number) =>
      faces < 0 ? add(at, low, at, high, STONE, isShown, -1) : add(at, high, at, low, STONE, isShown, 1);
    wall(side * inner, -0.3, topM, -side);
    wall(side * outer, -DECK_M, topM, side);
    add(...(side < 0 ? [-outer, topM, -inner, topM] as const : [inner, topM, outer, topM] as const), PAVING, isShown);
  }
  add(outer, -DECK_M, -outer, -DECK_M, WALL, isShown, 0, -1);
}

/** A tube with lamps, and around it a box of stone, which shows where the land does not cover it. */
function tunnel(add: AddStrip, isShown: (i: number) => boolean): void {
  TUBE.slice(1).forEach(([right, rightUp], i) => {
    const [left, leftUp] = TUBE[i]!;
    const [across, up] = [right - left, rightUp - leftUp];
    const size = Math.hypot(across, up);
    add(right, rightUp, left, leftUp, ROCK, isShown, up / size, -across / size);
  });
  for (const at of [-2.6, 2.6]) add(at + 0.12, 5, at - 0.12, 5, LAMP, (i) => isShown(i) && i % 2 === 0, 0, -1);
  add(-TUNNEL_HALF_M, -1, -TUNNEL_HALF_M, TUNNEL_HIGH_M, STONE, isShown, -1);
  add(TUNNEL_HALF_M, TUNNEL_HIGH_M, TUNNEL_HALF_M, -1, STONE, isShown, 1);
  add(-TUNNEL_HALF_M, TUNNEL_HIGH_M, TUNNEL_HALF_M, TUNNEL_HIGH_M, PAVING, isShown);
}

/** Draws one stretch of road: its surface, its rough edges, and in one other mesh its sides, its lines, and walls where the land is lower. */
export function roadMeshes({ road, land, spans, ways, finder, surfaces: kinds, street }: World, { from, to }: Stretch, tarmac: MeshLambertMaterial, painted: MeshLambertMaterial, vergeMaterial: MeshLambertMaterial, style: RoadStyle): Mesh[] {
  const { drawn } = road;
  // Numbers on the graphics card are not exact far from 0, so each stretch counts from its own first place.
  const origin = drawn[from]!;
  const kmM = Math.floor(origin.distanceM / 1000) * 1000;
  /** Where the road is drawn: the samples, and in bends also places between them. `i` is the last sample before a place, and `part` how far it is to the next. */
  const rows: { i: number; part: number; place: RoadPoint; distanceM: number; room: readonly [left: number, right: number] }[] = [];
  const roomAfter = (i: number): [number, number] => {
    const at = road.isLoop ? (i + drawn.length) % drawn.length : i;
    const [a, b] = [drawn[at], drawn[road.isLoop ? (at + 1) % drawn.length : at + 1]];
    return !a || !b || a.isTurn || b.isTurn ? [1, 1] : roomBetween(a, b);
  };
  /** At a sample: enough for the bends before and after it. */
  const roomAt = (i: number) => {
    const [before, after] = [roomAfter(i - 1), roomAfter(i)];
    return [Math.min(before[0], after[0]), Math.min(before[1], after[1])] as const;
  };
  for (let i = from; i <= to; i++) {
    const [a, b] = [drawn[i % drawn.length]!, drawn[(i + 1) % drawn.length]!];
    const startM = i < drawn.length ? a.distanceM : road.lengthM;
    const pieces = i === to ? 1 : Math.max(street.isOld ? STREET_PIECES : PIECES, Math.ceil(Math.abs(turnBetween(a, b)) / PIECE_TURN));
    const lengthM = (i + 1 < drawn.length ? b.distanceM : road.lengthM) - startM;
    const [room, next] = [roomAt(i), roomAt(i + 1)];
    for (let k = 0; k < pieces; k++) {
      const part = k / pieces;
      rows.push({
        i, part, place: k === 0 ? a : between(a, b, part), distanceM: startM + lengthM * part,
        room: [room[0] + (next[0] - room[0]) * part, room[1] + (next[1] - room[1]) * part],
      });
    }
  }
  const spacingM = drawn[1]!.distanceM - drawn[0]!.distanceM;
  const isBuilt = (i: number) => (spans?.between(i, "bridge") || spans?.between(i, "tunnel")) ?? false;
  /** From 0 on bridges, in tunnels and at the ends of the road, where its edges are straight, to 1. */
  const looseAt = (distanceM: number) => {
    const at = (distanceM - drawn[0]!.distanceM) / spacingM;
    const i = Math.floor(at + 1e-6);
    const sample = (k: number) => Number(!isBuilt(k) && !isBuilt(k - 1));
    const ends = Math.max(0, Math.min(1, distanceM / STEADY_M, (road.lengthM - distanceM) / STEADY_M));
    return ends * (sample(i) + (sample(i + 1) - sample(i)) * Math.max(0, at - i));
  };
  /** How far an edge is from where it should be. */
  const bent = (distanceM: number, seed: number, mostM: number) => mostM * looseAt(distanceM) * (0.75 * noise(seed + 41, distanceM / 7, 0.5) + 0.25 * noise(seed + 47, distanceM / 1.9, 0.5));
  /** From the middle of the road to its edge, on one side. */
  const halfAt = (distanceM: number, side = 0) => {
    const halfM = street.halfNear(distanceM);
    return side === 0 ? halfM : halfM + bent(distanceM, Math.sign(side), 0.1);
  };
  /** Where something that is beside the middle of a usual road is here. */
  const narrowed = (side: number, distanceM: number) => {
    const halfM = halfAt(distanceM, side);
    return Math.abs(side) <= HALF_M ? (side * halfM) / HALF_M : side - Math.sign(side) * (HALF_M - halfM);
  };
  const shape = () => ({ positions: [] as number[], normals: [] as number[], colors: [] as number[], places: [] as number[], surfaces: [] as number[], indices: [] as number[] });
  /** Adds a strip along the road, from `left` to `right` of its middle, at heights above it. A wall `faces` left (-1) or right (1), and with `faceUp` partly up or down. */
  const strip = (into: ReturnType<typeof shape>, left: number, leftUp: Up, right: number, rightUp: Up, color?: Color, isShown = (_: number) => true, faces = 0, faceUp = 0, made = faces ? STONES : 0, pavementTo?: (row: number) => number) => {
    const first = into.positions.length / 3;
    rows.forEach(({ i, place, distanceM, room }, row) => {
      const [sin, cos] = [Math.sin(place.heading), Math.cos(place.heading)];
      const rise = place.gradientPercent / 100;
      const size = Math.hypot(1, rise);
      for (const [usual, up] of [[left, leftUp], [right, rightUp]] as const) {
        const outerM = Math.abs(usual) - PAVEMENT.outerM;
        const side = pavementTo && outerM >= 0 ? Math.sign(usual) * (pavementTo(row) + outerM) : narrowed(usual, distanceM);
        const width = room[side < 0 ? 0 : 1];
        const upM = typeof up === "number" ? up : up(place, width);
        into.positions.push(place.east + sin * side * width - origin.east, place.height + upM - origin.height, -(place.north - cos * side * width - origin.north));
        if (faces) into.normals.push(faces * sin, faceUp, faces * cos);
        else into.normals.push((-rise * cos) / size, 1 / size, (rise * sin) / size);
        into.places.push(side, distanceM);
        into.surfaces.push(distanceM - kmM, made === SLABS || made === SETTS ? side : place.height + upM, made);
        if (color) into.colors.push(color.r, color.g, color.b);
      }
      if (i === to || !isShown(i)) return;
      // Where the ride comes back over a road, the road is there already.
      const [sample, next] = [drawn[i % drawn.length]!, drawn[(i + 1) % drawn.length]!];
      if (sample.isTurn || next.isTurn || (sample.isRepeat && next.isRepeat)) return;
      const a = first + row * 2;
      into.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    });
  };
  /** Paints a line of this width, flat on the road. */
  const paint = (into: ReturnType<typeof shape>, middleM: number, wideM: number, { color, dashM, gapM }: Line, isShown: (i: number) => boolean) => {
    const every = dashM !== undefined && gapM !== undefined ? dashM + gapM : undefined;
    /** One edge of the line where the road is drawn. */
    const at = ({ place, room, distanceM }: (typeof rows)[number], side: number) => {
      const fromEdgeM = HALF_M - Math.abs(side);
      const awayM = (Math.abs(side) < 1 ? side : Math.sign(side) * (halfAt(distanceM) - fromEdgeM)) * room[side < 0 ? 0 : 1];
      return [place.east + Math.sin(place.heading) * awayM - origin.east, place.height + 0.03 - origin.height, -(place.north - Math.cos(place.heading) * awayM - origin.north)] as const;
    };
    rows.slice(1).forEach((b, k) => {
      const a = rows[k]!;
      const [sample, next] = [drawn[a.i % drawn.length]!, drawn[(a.i + 1) % drawn.length]!];
      const longM = b.distanceM - a.distanceM;
      if (longM <= 0 || !isShown(a.i) || sample.isTurn || next.isTurn || (sample.isRepeat && next.isRepeat)) return;
      const sides = [middleM - wideM / 2, middleM + wideM / 2].map((side) => ({ side, from: at(a, side), to: at(b, side) }));
      const rise = a.place.gradientPercent / 100;
      const size = Math.hypot(1, rise);
      const piece = (fromM: number, toM: number) => {
        const first = into.positions.length / 3;
        for (const distanceM of [fromM, toM]) for (const { side, from, to } of sides) {
          const part = (distanceM - a.distanceM) / longM;
          into.positions.push(...from.map((value, axis) => value + (to[axis]! - value) * part));
          into.normals.push((-rise * Math.cos(a.place.heading)) / size, 1 / size, (rise * Math.sin(a.place.heading)) / size);
          into.places.push(side, distanceM);
          into.surfaces.push(distanceM - kmM, side, PAINTED);
          into.colors.push(color.r, color.g, color.b);
        }
        into.indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
      };
      if (!every) return piece(a.distanceM, b.distanceM);
      for (let n = Math.floor(a.distanceM / every); n * every < b.distanceM; n++) {
        const [fromM, toM] = [Math.max(a.distanceM, n * every), Math.min(b.distanceM, n * every + dashM!)];
        if (toM > fromM) piece(fromM, toM);
      }
    });
  };
  const [surface, rest, verge] = [shape(), shape(), shape()];
  strip(surface, -HALF_M, 0, HALF_M, 0);
  const surfaceOf = Array.from({ length: to - from + 2 }, (_, i) => surfaceAt(kinds, Math.max(0, Math.min(road.lengthM, drawn[(from + i) % drawn.length]!.distanceM)))); // to a roundabout it goes on as it was
  const nearM = Math.floor(origin.distanceM / NEAR_M) * NEAR_M;
  for (let i = 0; i < surface.places.length; i += 2) {
    const { i: sample, part } = rows[i / 4 | 0]!;
    const share = (kind: string) => Number(surfaceOf[sample - from] === kind) * (1 - part) + Number(surfaceOf[sample - from + 1] === kind) * part;
    surface.surfaces.splice((i / 2) * 3, 3, share("gravel"), share("cobbles"), surface.places[i + 1]! - nearM);
  }
  /** Whether a place beside the road is on, or within this far of the edge of, another part of the road that is as high. */
  const isOnOther = (i: number, usual: number, beyondM: number) => {
    const { east, north, heading, height, distanceM } = drawn[i % drawn.length]!;
    const side = narrowed(usual, distanceM);
    return finder.nearest(east + Math.sin(heading) * side, north - Math.cos(heading) * side, halfAt(distanceM) + beyondM,
      (k) => Math.abs(k - (i % drawn.length)) > 4 && Math.abs(k - (i % drawn.length)) < drawn.length - 4 && !drawn[k]!.isRepeat && !drawn[k]!.isTurn && Math.abs(drawn[k]!.height - height) < 0.8) !== undefined;
  };
  const isSideFree = (side: number, beyondM: number) => (i: number) => !isOnOther(i, side, beyondM) && !isOnOther(i + 1, side, beyondM);
  /** Where a road turns back on the spot, its inside is open: a round piece of road fills it. */
  const isSpot = (i: number) => Math.min(...roomAfter(i)) < 0.5;
  for (let i = from; i < to; i++) {
    if (!isSpot(i)) continue;
    const [a, b] = [drawn[i % drawn.length]!, drawn[(i + 1) % drawn.length]!];
    const middle = between(a, b, 0.5);
    const [x, y] = [Math.cos(b.heading) - Math.cos(a.heading), Math.sin(b.heading) - Math.sin(a.heading)];
    const size = Math.hypot(x, y);
    const [east, north] = [middle.east + (x / size) * ROUND_M, middle.north + (y / size) * ROUND_M];
    const first = surface.positions.length / 3;
    for (let k = 0; k <= 16; k++) {
      const [out, up] = k === 0 ? [0, 0] : [HALF_M * Math.cos((k / 16) * 2 * Math.PI), HALF_M * Math.sin((k / 16) * 2 * Math.PI)];
      surface.positions.push(east + out - origin.east, middle.height - 0.015 - origin.height, -(north + up - origin.north));
      surface.normals.push(0, 1, 0);
      surface.places.push(out, a.distanceM + up);
      surface.surfaces.push(Number(surfaceOf[i - from] === "gravel"), Number(surfaceOf[i - from] === "cobbles"), a.distanceM + up - nearM);
      if (k > 0) surface.indices.push(first, first + k, first + (k % 16) + 1);
    }
  }
  const { turns, lengthM } = road;
  const [firstM, lastM] = turns ? [MOUTH_M - turns[0].linkM, lengthM + turns[1].linkM - MOUTH_M] : [-Infinity, Infinity];
  const isPainted = (i: number) => ![-2, -1, 0, 1, 2].some((k) => isSpot(i + k)) && drawn[i % drawn.length]!.distanceM > firstM && (!turns || drawn[i + 1]!.distanceM < lastM) && surfaceOf[i - from] === "tarmac" && surfaceOf[i - from + 1] === "tarmac";
  const isInTown = (i: number) => { const { east, north } = drawn[i % drawn.length]!; return !street.isOld && land.town.has(east, north); };
  const isOn = (kind: Span["kind"]) => (i: number) => spans?.between(i, kind) ?? false;
  const has = (kind: Span["kind"]) => Array.from({ length: to - from }, (_, i) => from + i).some(isOn(kind));
  if (has("bridge")) bridge((...part) => strip(rest, ...part), isOn("bridge"));
  if (has("tunnel")) tunnel((...part) => strip(rest, ...part), isOn("tunnel"));
  for (const [color, isHere] of [[VERGE, (i: number) => !isInTown(i)], [PAVEMENT.color, isInTown]] as const) { // the sides, down into the land
    const isShown = (side: number) => (i: number) => isHere(i) && isSideFree(side, 0)(i);
    strip(rest, -HALF_M - VERGE_M, -VERGE_M, -HALF_M, 0, color, isShown(-HALF_M - VERGE_M));
    strip(rest, HALF_M, 0, HALF_M + VERGE_M, -VERGE_M, color, isShown(HALF_M + VERGE_M));
  }
  for (const faces of [-1, 1]) {
    const side = faces * (HALF_M + VERGE_M);
    /** How far the land beside the road is below it. */
    const landUp = ({ east, north, heading, height }: RoadPoint, width = 1) => land.heightAt(east + Math.sin(heading) * side * width, north - Math.cos(heading) * side * width) - height;
    /** The same for each sample. */
    const landOf = new Map<number, number>();
    const landAt = (i: number) => {
      const known = landOf.get(i);
      if (known !== undefined) return known;
      const upM = landUp(drawn[i % drawn.length]!);
      landOf.set(i, upM);
      return upM;
    };
    // The rough edge ends at bridges, tunnels, walls and side roads, but not at a path.
    const hasVerge = (i: number, lowestM = -0.6) => {
      if (isOn("bridge")(i) || isOn("tunnel")(i) || i + 1 >= drawn.length && !road.isLoop) return false;
      if (turns && (drawn[i]!.distanceM <= firstM || drawn[i + 1]!.distanceM >= lastM)) return false;
      const [a, b] = [drawn[i % drawn.length]!, drawn[(i + 1) % drawn.length]!];
      const halfM = halfAt(a.distanceM);
      return Math.min(landAt(i), landAt(i + 1)) > lowestM && [0, 0.5, 1].every((part) => {
        const [sin, cos] = [Math.sin(a.heading), Math.cos(a.heading)];
        const place = (awayM: number) => [a.east + (b.east - a.east) * part + sin * faces * awayM, a.north + (b.north - a.north) * part - cos * faces * awayM] as const;
        return (ways?.isFree(...place(halfM + 0.8), 0.6, true) ?? true) && finder.isClear(...place(halfM + VERGE_WIDE_M), halfM + 0.5);
      });
    };
    const hasPavement = (i: number) => {
      if (i < 0 || (i >= drawn.length && !road.isLoop) || !(street.pavementTo(i, faces) || street.pavementTo(i + 1, faces)) || !hasVerge(i, street.isOld ? OLD_PAVEMENT.lowestM : undefined) || isOnOther(i, faces * PAVEMENT.outerM, 0.5) || isOnOther(i, faces * (HALF_M + 1), 0.5)) return false;
      const { east, north, heading } = drawn[i % drawn.length]!;
      const awayM = faces * (street.halfAt(i) + 1);
      return ways?.isFree(east + Math.sin(heading) * awayM, north - Math.cos(heading) * awayM, 0.3) ?? true;
    };
    const shown = Array.from({ length: to - from }, (_, i) => hasVerge(from + i) && !hasPavement(from + i) && !isInTown(from + i));
    const paved = Array.from({ length: to - from + 2 }, (_, i) => hasPavement(from + i - 1));
    if (paved.slice(1, -1).some(Boolean)) {
      const rowOf = new Map(rows.map(({ place, i, part }) => [place, i + part]));
      /** The kerb is lower where the pavement ends, as at a side street. */
      const kerbUp = (place: RoadPoint) => {
        const at = rowOf.get(place)!;
        const [before, after] = [paved[Math.ceil(at) - from]!, paved[Math.floor(at) - from + 1]!];
        return before && after ? PAVEMENT.upM : 0.02;
      };
      /** Where the land goes up, the pavement goes with it. Where it ends, it lies on the land. */
      const outerUp = (place: RoadPoint, width: number) => {
        const [up, onLand] = [kerbUp(place), landUp(place, (width * PAVEMENT.outerM) / (HALF_M + VERGE_M)) + 0.05];
        return up < PAVEMENT.upM ? onLand : Math.max(up, onLand);
      };
      const isShown = (i: number) => paved[i - from + 1]!;
      /** From the middle of the road to the end of the pavement. It gets narrow, and round, where it ends. */
      const pavementTo = (row: number) => {
        const { i, part, distanceM } = rows[row]!;
        const at = (sample: number) => (paved[sample - from] && paved[sample - from + 1] ? street.pavementTo(sample, faces) : 0);
        const [a, b] = [at(i), at(i + 1)];
        const kerbM = halfAt(distanceM, faces) + 0.18;
        const outerM = a && b ? a + (b - a) * part * part * (3 - 2 * part) : kerbM + Math.max(0, (a || b) - kerbM) * Math.sqrt(a ? 1 - part : part);
        return Math.max(kerbM, outerM + bent(distanceM, faces + 5, 0.14) * (a && b ? 1 : 0));
      };
      const { color: stones, kerb } = street.isOld ? OLD_PAVEMENT : PAVEMENT;
      const edgeM = faces * HALF_M;
      if (street.isOld) strip(rest, Math.min(edgeM, edgeM - faces * OLD_PAVEMENT.gutterM), 0.02, Math.max(edgeM, edgeM - faces * OLD_PAVEMENT.gutterM), 0.02, stones, isShown, 0, 0, SETTS);
      if (faces < 0) strip(rest, edgeM, kerbUp, edgeM, 0, kerb, isShown, 1, 0, KERB);
      else strip(rest, edgeM, 0, edgeM, kerbUp, kerb, isShown, -1, 0, KERB);
      const across = [[HALF_M, kerbUp, kerb], [HALF_M + 0.18, kerbUp, stones], [PAVEMENT.outerM, outerUp, stones], [PAVEMENT.downM, (place: RoadPoint, width: number) => Math.min(0, landUp(place, width)) - 0.3, stones]] as const;
      across.slice(1).forEach(([outerM, up], n) => {
        const [innerM, innerUp, color] = across[n]!;
        const [in_, out] = [[faces * innerM, innerUp], [faces * outerM, up]] as const;
        const [left, right] = faces < 0 ? [out, in_] : [in_, out];
        strip(rest, ...left, ...right, color, isShown, 0, 0, n === 0 ? KERB : street.isOld ? SETTS : SLABS, pavementTo);
      });
    }
    const across = [[-VERGE_OVER_M, 0.02], [0, 0.02], [0.7, landUp], [VERGE_WIDE_M, landUp]] as const;
    across.slice(1).forEach(([outer, outerUp], n) => {
      const [inner, innerUp] = across[n]!;
      const lifted = (up: Up): Up => (typeof up === "number" ? up : (place, width) => up(place, width) + 0.04);
      const [in_, out] = [[faces * (HALF_M + inner), lifted(innerUp)], [faces * (HALF_M + outer), lifted(outerUp)]] as const;
      const [left, right] = faces < 0 ? [out, in_] : [in_, out];
      strip(verge, ...left, ...right, undefined, (i) => shown[i - from]!);
    });
    const foot = (place: RoadPoint, width: number) => Math.min(-VERGE_M, landUp(place, width) - 0.7);
    const [first, second] = faces < 0 ? [foot, -VERGE_M] : [-VERGE_M, foot]; // so that the front is outside
    strip(rest, side, first, side, second, WALL, (i) => !isOn("bridge")(i) && Math.min(landAt(i), landAt(i + 1)) < -VERGE_M, faces);
  }
  const { middle, edge, isDouble } = style;
  // Narrow roads have no line in the middle, and very narrow ones none at all.
  const isWide = (wideM: number) => (i: number) => Math.min(street.halfAt(i), street.halfAt(i + 1)) * 2 >= wideM;
  if (middle) for (const side of isDouble ? [-0.12, 0.12] : [0]) paint(rest, side, isDouble ? 0.12 : 0.15, middle, (i) => isPainted(i) && isWide(LINES.middleFromM)(i) && isSideFree(0, 0)(i));
  if (edge) for (const side of [-1, 1]) paint(rest, side * (HALF_M - 0.275), 0.15, edge, (i) => isPainted(i) && isWide(LINES.edgeFromM)(i) && !isInTown(i) && !street.pavementTo(i, side) && isSideFree(side * HALF_M, 0)(i));
  return [[surface, tarmac], [rest, painted], [verge, vergeMaterial]].flatMap(([made, material]) => {
    const { positions, normals, colors, places, surfaces, indices } = made as ReturnType<typeof shape>;
    if (indices.length === 0) return [];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    if (made === verge) {
      const fromEdge = (_: number, i: number) => (i % 2 === 0 ? Math.abs(places[i]!) - halfAt(places[i + 1]!, places[i]!) : places[i]! - nearM + (places[i - 1]! < 0 ? 300 : 0));
      geometry.setAttribute("verge", new Float32BufferAttribute(places.map(fromEdge), 2));
    } else geometry.setAttribute("surface", new Float32BufferAttribute(surfaces, 3));
    if (colors.length > 0) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    else if (made === surface) {
      geometry.setAttribute("road", new Float32BufferAttribute(Array.from({ length: places.length / 2 }, (_, k) => [places[2 * k]!, places[2 * k + 1]!, halfAt(places[2 * k + 1]!)]).flat(), 3));
      const isRoofed = isOn("tunnel");
      geometry.setAttribute("roofed", new Float32BufferAttribute(Array.from({ length: places.length / 2 }, (_, k) => {
        const { i, part } = rows[k >> 1] ?? rows[0]!;
        return Number(isRoofed(i) || (part === 0 && isRoofed(i - 1)));
      }), 1));
    }
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry, material as MeshLambertMaterial);
    mesh.position.set(origin.east, origin.height, -origin.north);
    mesh.receiveShadow = true;
    mesh.castShadow = made === rest && (has("bridge") || has("tunnel"));
    return [mesh];
  });
}
