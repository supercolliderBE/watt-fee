// SPDX-License-Identifier: AGPL-3.0-or-later
import { toMetres, type RouteLocation } from "./location.ts";
import type { Route } from "./route.ts";

/** One place of a recorded ride. This is all that is ever taken from a file. */
export interface TrackPoint {
  latitude: number;
  longitude: number;
  heightM?: number;
}

/** Why a ride cannot become a route, in words for the rider. */
export class RouteProblem extends Error {}

const STEP_M = 10; // between places while cleaning
const SHORTEST_M = 500;
export const LONGEST_M = 300_000;
const LARGEST_GAP_M = 2000;
const LEAST_MOVE_M = 6; // less is only the GPS wandering while the rider stands still
const LOOP_GAP_M = 100;
const STEEPEST = 0.2;
const SAME_ROAD_M = 14; // two rides over one road differ about this much at most
const SAME_HEIGHT_M = 15; // with more between them, one road lies above the other
const TURN_STEPS = 60; // a ride that turns round and one through a hairpin look alike this close to the bend
const TURN_HEIGHT_M = 3;
const FADE = 8; // steps
export const LONGEST_ROUTE_NAME = 60;

type Places = { east: number[]; north: number[]; height: number[] };

/** Turns a recorded ride into a road: in metres from its start, without the errors of the GPS. */
export function routeFromTrack(track: TrackPoint[], name: string, id: string, seed: number): { route: Route; hasHeights: boolean } {
  const location = locate(track);
  const line = withoutErrors(inMetres(track, location));
  const hasHeights = line.some(({ height }) => height !== undefined);
  const places = evenly(line);
  const { east, north } = places;
  let height = limitGradient(smoothSlope(smoothSlope(places.height, 6), 6));
  const last = east.length - 1;
  const endsAtStart = Math.hypot(east[last]! - east[0]!, north[last]! - north[0]!) < LOOP_GAP_M && last * STEP_M > 2 * SHORTEST_M;
  // A ride that comes back over its own road would have to turn round at the start, so it ends there instead.
  const way = (from: number, to: number) => Math.atan2(north[to]! - north[from]!, east[to]! - east[from]!);
  const isLoop = endsAtStart && Math.cos(way(0, 10) - way(last - 10, last)) > -0.5;
  if (endsAtStart) {
    // The start and finish are one place, so they get one height.
    const difference = height[last]! - height[0]!;
    height = height.map((value, i) => value - (difference * i) / last);
  }
  const road = shareRoads({ east: smoothBends(smoothBends(east)), north: smoothBends(smoothBends(north)), height });
  const points = road.east.map((_, i): [number, number, number] => [round(road.east[i]!), round(road.north[i]!), round(road.height[i]!)]);
  // A loop closes by itself, so its end may not lie on its start.
  while (isLoop && Math.hypot(points.at(-1)![0] - points[0]![0], points.at(-1)![1] - points[0]![1]) < STEP_M) points.pop();
  return {
    hasHeights,
    route: { format: "watt-fee-route", version: 1, id, name: cleanRouteName(name), seed, generatorVersion: 1, setting: {},
      // A road without heights is flat, and would not fit in the real land.
      ...(hasHeights && { location }), segments: [{ id: "main", isLoop, points }] },
  };
}

export const cleanRouteName = (name: string): string => name.replace(/\s+/g, " ").trim().slice(0, LONGEST_ROUTE_NAME) || "My route";

const round = (value: number) => Math.round(value * 10) / 10;

/** The first place of a ride is 0 metres east and north. */
function locate(track: TrackPoint[]): RouteLocation {
  const first = track[0];
  if (!first) throw new RouteProblem("There is no recorded line in this file. Rides from indoors often have none.");
  return { latitude: first.latitude, longitude: first.longitude, middleLatitude: track.reduce((sum, p) => sum + p.latitude, 0) / track.length };
}

const inMetres = (track: TrackPoint[], location: RouteLocation) =>
  track.map(({ latitude, longitude, heightM }) => ({ ...toMetres(location, latitude, longitude), height: heightM }));

type Line = ReturnType<typeof inMetres>;
const apart = (a: Line[number], b: Line[number]) => Math.hypot(a.east - b.east, a.north - b.north);

/** Leaves out standing still, and single places far off the line. */
function withoutErrors(line: Line): Line {
  const kept: Line = [];
  line.forEach((place, i) => {
    const previous = kept.at(-1);
    const next = line[i + 1];
    if (previous && apart(previous, place) < LEAST_MOVE_M) return;
    if (previous && next && apart(previous, place) + apart(place, next) > 3 * apart(previous, next) + 100) return;
    if (previous && apart(previous, place) > LARGEST_GAP_M) {
      throw new RouteProblem(`This ride has a gap of ${(apart(previous, place) / 1000).toFixed(1)} km without any recording, so its road is unknown there.`);
    }
    kept.push(place);
  });
  const lengthM = kept.reduce((sum, place, i) => sum + (i ? apart(kept[i - 1]!, place) : 0), 0);
  if (lengthM < SHORTEST_M) throw new RouteProblem(`This line is too short for a route: at least ${SHORTEST_M} metres are needed.`);
  if (lengthM > LONGEST_M) throw new RouteProblem(`This ride is too long for a route: at most ${LONGEST_M / 1000} km is possible.`);
  return kept;
}

/** Places at equal distances. Heights that are missing are filled in from both sides; without any, the road is flat. */
function evenly(line: Line): Places {
  const known = line.flatMap(({ height }, i) => (height === undefined ? [] : [i]));
  let k = 0;
  const heights = line.map(({ height }, i) => {
    if (height !== undefined) return height;
    while (k < known.length && known[k]! < i) k++;
    const [before, after] = [known[k - 1], known[k]];
    if (before === undefined || after === undefined) return line[before ?? after ?? 0]!.height ?? 0;
    return line[before]!.height! + ((line[after]!.height! - line[before]!.height!) * (i - before)) / (after - before);
  });
  const places: Places = { east: [], north: [], height: [] };
  let ahead = 0; // from the last corner to the next place
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const lengthM = apart(a, b);
    for (; ahead < lengthM; ahead += STEP_M) {
      const part = ahead / lengthM;
      places.east.push(a.east + (b.east - a.east) * part);
      places.north.push(a.north + (b.north - a.north) * part);
      places.height.push(heights[i - 1]! + (heights[i]! - heights[i - 1]!) * part);
    }
    ahead -= lengthM;
  }
  return places;
}

/** Fits a curve through five places, instead of taking their average: that would cut off every hairpin. */
function smoothBends(values: number[]): number[] {
  return values.map((value, i) => (i < 2 || i > values.length - 3 ? value
    : (-3 * (values[i - 2]! + values[i + 2]!) + 12 * (values[i - 1]! + values[i + 1]!) + 17 * value) / 35));
}

/** Fits a slope through some steps on both sides, so that a road may start or end on a hill. */
function smoothSlope(values: number[], steps: number): number[] {
  return values.map((_, i) => {
    const [from, to] = [Math.max(0, i - steps), Math.min(values.length - 1, i + steps)];
    const middle = (from + to) / 2;
    let [sum, tilt, spread] = [0, 0, 0];
    for (let k = from; k <= to; k++) {
      sum += values[k]!;
      tilt += (k - middle) * values[k]!;
      spread += (k - middle) ** 2;
    }
    return sum / (to - from + 1) + (tilt / spread) * (i - middle);
  });
}

/** Steeper than any road is an error of the recording. What this leaves out is spread over the whole road. */
function limitGradient(heights: number[]): number[] {
  const limited = [heights[0]!];
  for (let i = 1; i < heights.length; i++) {
    const rise = heights[i]! - heights[i - 1]!;
    limited.push(limited[i - 1]! + Math.max(-STEEPEST * STEP_M, Math.min(STEEPEST * STEP_M, rise)));
  }
  const last = heights.length - 1;
  const left = heights[last]! - limited[last]!;
  return limited.map((height, i) => height + (left * i) / last);
}

/**
 * Where the ride comes back over a road, in either direction, both get exactly the same line and
 * height. Otherwise the errors of the GPS would make two roads through each other.
 */
function shareRoads({ east, north, height }: Places): Places {
  const count = east.length;
  const blocks = new Map<string, number[]>();
  const block = (value: number) => Math.floor(value / 20);
  const direction = Array.from({ length: count }, (_, i) => {
    const [a, b] = [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
    return Math.atan2(north[b]! - north[a]!, east[b]! - east[a]!);
  });
  /** All metres up and down from the start. */
  const upAndDown = [0];
  for (let i = 1; i < count; i++) upAndDown.push(upAndDown[i - 1]! + Math.abs(height[i]! - height[i - 1]!));
  const isSameHeight = (i: number, j: number) => {
    const apartM = Math.abs(height[j]! - height[i]!);
    if (i - j >= TURN_STEPS) return apartM < SAME_HEIGHT_M;
    // A hairpin goes on climbing, but a ride that turns round goes back down what it just climbed.
    return apartM < TURN_HEIGHT_M || apartM < 0.5 * (upAndDown[i]! - upAndDown[j]!);
  };
  const moves: ([number, number, number] | undefined)[] = [];
  for (let i = 0; i < count; i++) {
    let first: number | undefined;
    const away = (j: number) => Math.hypot(east[j]! - east[i]!, north[j]! - north[i]!);
    for (let c = block(east[i]!) - 1; c <= block(east[i]!) + 1; c++) {
      for (let r = block(north[i]!) - 1; r <= block(north[i]!) + 1; r++) {
        for (const j of blocks.get(`${c} ${r}`) ?? []) {
          const along = Math.cos(direction[i]! - direction[j]!);
          const isSame = (along > 0.85 && i - j > 20) || (along < -0.85 && i - j > 6);
          if (isSame && away(j) < SAME_ROAD_M && isSameHeight(i, j) && (first === undefined || j < first)) first = j;
        }
      }
    }
    if (first !== undefined) {
      while (first + 1 < i && away(first + 1) < away(first)) first++;
      // The nearest place on the line through that place.
      const [dx, dy] = [Math.cos(direction[first]!), Math.sin(direction[first]!)];
      const along = (east[i]! - east[first]!) * dx + (north[i]! - north[first]!) * dy;
      const neighbour = Math.min(count - 1, Math.max(0, first + Math.sign(along)));
      const part = Math.min(1, Math.abs(along) / STEP_M);
      moves[i] = [
        east[first]! + dx * along - east[i]!, north[first]! + dy * along - north[i]!,
        height[first]! + (height[neighbour]! - height[first]!) * part - height[i]!,
      ];
    }
    const key = `${block(east[i]!)} ${block(north[i]!)}`;
    const list = blocks.get(key);
    if (list) list.push(i);
    else blocks.set(key, [i]);
  }

  // Between those parts, the road goes back to its own line gradually.
  const before: (number | undefined)[] = [];
  const after: (number | undefined)[] = [];
  for (let i = 0, k: number | undefined; i < count; i++) before[i] = k = moves[i] ? i : k;
  for (let i = count - 1, k: number | undefined; i >= 0; i--) after[i] = k = moves[i] ? i : k;
  const moved = (values: number[], axis: 0 | 1 | 2) => values.map((value, i) => {
    const [a, b] = [before[i], after[i]];
    const from = a === undefined ? 0 : moves[a]![axis];
    const to = b === undefined ? 0 : moves[b]![axis];
    if (a !== undefined && a === b) return value + from;
    if (a !== undefined && b !== undefined && b - a <= 2 * FADE) return value + from + ((to - from) * (i - a)) / (b - a);
    const fade = (steps: number) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, steps / FADE));
    return value + (a === undefined ? 0 : from * fade(i - a)) + (b === undefined ? 0 : to * fade(b - i));
  });
  return { east: moved(east, 0), north: moved(north, 1), height: moved(height, 2) };
}
