// SPDX-License-Identifier: AGPL-3.0-or-later
import { isWidthList, type WidthList } from "./width.ts";
import type { RouteLocation } from "./location.ts";
import { RoadFinder } from "./road-finder.ts";
import { isSurfaceList, type SurfaceList } from "./surface.ts";
import { reversed, RING_M, turningPlace, type TurningPlace } from "./turning-place.ts";

/** The route file format. Positions are in metres: east, north and height. */
export interface Route {
  format: "watt-fee-route";
  version: 1;
  id: string;
  name: string;
  /** Decides where trees and hills beside the road go: the same seed gives the same world. */
  seed: number;
  generatorVersion: 1;
  /** Appearance only (SPEC.md 1.6). With a `crater`, the road is on a volcano; the others are not used yet. */
  setting: { region?: string; terrain?: string; season?: string; crater?: [latitude: number, longitude: number] };
  /** Where the real road is. Absent for made-up routes, for files without heights, and in routes from before this was kept. */
  location?: RouteLocation;
  /** For now, every route has one segment. */
  segments: { id: string; isLoop: boolean; points: [east: number, north: number, height: number][]; /** Absent if nobody looked. Then the map that is loaded for the land decides. */ surfaces?: SurfaceList; /** How wide the road really is, as far as anybody measured that: 0 where it is not known. */ widths?: WidthList; /** How wide the real street is, in metres. Only for old, narrow ones: absent for a usual road. */ streetM?: number }[];
}

const isNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value);

/** Whether something that was saved or received is a route that this app can ride. */
export function isRoute(value: unknown): value is Route {
  const route = value as Partial<Route> | null | undefined;
  const segment = route?.segments?.[0];
  return route?.format === "watt-fee-route" && route.version === 1 && typeof route.id === "string" && typeof route.name === "string"
    && (route.location === undefined || [route.location?.latitude, route.location?.longitude, route.location?.middleLatitude].every(isNumber))
    && isNumber(route.seed) && Array.isArray(segment?.points) && typeof segment.isLoop === "boolean" && segment.points.length >= 4 && (segment.surfaces === undefined || isSurfaceList(segment.surfaces))
    && (segment.streetM === undefined || (isNumber(segment.streetM) && segment.streetM >= 3.5 && segment.streetM <= 7))
    && (segment.widths === undefined || isWidthList(segment.widths))
    && segment.points.every((point) => Array.isArray(point) && point.length === 3 && point.every(isNumber));
}

/** Keeps the routes that the rider made. */
export interface RouteStore {
  list(): Promise<Route[]>;
  save(route: Route): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface RoadPoint {
  east: number;
  north: number;
  height: number;
  /** Direction of travel, in radians: 0 is east, and a quarter turn left is north. */
  heading: number;
  gradientPercent: number;
}

const SPACING_M = 5;
const REPEAT_M = 3.2; // the road comes back over itself if it is this close; samples are at most half of 5 m apart
const PIECES = 40; // between two points of the route, to measure its length
const SMOOTH_SAMPLES = 6; // on each side: 30 m

/** A smooth road through the points of a segment, which can be looked up by distance. Without a loop, it goes on to a roundabout at both ends. */
export class Road {
  readonly lengthM: number;
  readonly samples: readonly RoadPoint[];
  readonly isLoop: boolean;
  /** On which side people ride: 1 is right, and -1 is left. */
  readonly side: 1 | -1;
  /** Where riders can turn round: past the start, and past the end. Not on a loop. */
  readonly turns: readonly [start: TurningPlace, end: TurningPlace] | undefined;
  /** Everything there is to see: the samples, and the roads to the roundabouts before and behind them. */
  readonly drawn: readonly (RoadPoint & {
    distanceM: number;
    /** An earlier part of the road already lies here. */
    isRepeat: boolean;
    /** Part of the ring of a roundabout, which is drawn in its own way. */
    isTurn: boolean;
  })[];

  constructor(points: Route["segments"][number]["points"], isLoop = true, side: 1 | -1 = 1) {
    this.side = side;
    this.isLoop = isLoop;
    const curve: { at: number; place: number[] }[] = [];
    let lengthM = 0;
    let previous: number[] | undefined;
    for (let i = 0; i < points.length - (isLoop ? 0 : 1); i++) {
      for (let j = 0; j < PIECES; j++) {
        const place = smoothPoint(points, i, j / PIECES, isLoop);
        if (previous) lengthM += Math.hypot(place[0]! - previous[0]!, place[1]! - previous[1]!);
        curve.push({ at: lengthM, place });
        previous = place;
      }
    }
    const end = isLoop ? curve[0]!.place : points.at(-1)!;
    lengthM += Math.hypot(end[0]! - previous![0]!, end[1]! - previous![1]!);
    curve.push({ at: lengthM, place: end });
    this.lengthM = lengthM;

    const steps = Math.round(lengthM / SPACING_M);
    const count = isLoop ? steps : steps + 1;
    const places: number[][] = [];
    for (let i = 0, c = 0; i < count; i++) {
      const at = (i / steps) * lengthM;
      while (c + 2 < curve.length && curve[c + 1]!.at < at) c++;
      const [from, to] = [curve[c]!, curve[c + 1]!];
      const part = to.at > from.at ? (at - from.at) / (to.at - from.at) : 0;
      places.push(from.place.map((value, axis) => value + (to.place[axis]! - value) * part));
    }
    const index = (i: number) => (isLoop ? (i + count) % count : Math.min(count - 1, Math.max(0, i)));
    const around = (i: number) => places[index(i)]!;
    const heights = places.map((_, i) => {
      let sum = 0;
      for (let k = -SMOOTH_SAMPLES; k <= SMOOTH_SAMPLES; k++) sum += around(i + k)[2]!;
      return sum / (2 * SMOOTH_SAMPLES + 1);
    });
    const headings = places.map((_, i) => Math.atan2(around(i + 1)[1]! - around(i - 1)[1]!, around(i + 1)[0]! - around(i - 1)[0]!));
    const isRepeat = shareHeights(places, headings, heights);
    this.samples = places.map(([east, north], i) => {
      const rise = heights[index(i + 1)]! - heights[index(i - 1)]!;
      return {
        east: east!, north: north!, height: heights[i]!,
        heading: headings[i]!,
        gradientPercent: (rise / (((isLoop || (i > 0 && i < count - 1) ? 2 : 1) * lengthM) / steps)) * 100,
      };
    });
    const spacingM = lengthM / steps;
    const ridden = this.samples.map((sample, i) => ({ ...sample, isRepeat: isRepeat[i]!, isTurn: false }));
    if (isLoop) {
      this.drawn = ridden.map((sample, i) => ({ ...sample, distanceM: i * spacingM }));
      return;
    }
    const finder = new RoadFinder(this.samples, 50);
    const startTurn = turningPlace(reversed(this.samples[0]!), 0, finder, side);
    const turns = [startTurn, turningPlace(this.samples[count - 1]!, count - 1, finder, side, startTurn)] as const;
    this.turns = turns;
    const links = turns.map((turn) => Array.from({ length: Math.floor((turn.linkM - RING_M) / spacingM) + 1 }, (_, i) => ({ ...turn.link((i + 1) * spacingM), isRepeat: false, isTurn: false })));
    // The roads to the roundabouts may also lie on the road: a ride there and back ends where it started. The road itself goes first.
    const order = [...ridden, ...links.flat()];
    const orderHeights = order.map(({ height }) => height);
    const lies = shareHeights(order.map(({ east, north }) => [east, north]), order.map(({ heading }) => heading), orderHeights);
    order.forEach((sample, i) => {
      if (i >= count) Object.assign(sample, { height: orderHeights[i], isRepeat: lies[i] });
    });
    turns.forEach((turn, i) => turn.linkHeights.push(...links[i]!.map(({ height }) => height)));
    const [before, after] = turns.map((turn, i) => [...links[i]!, ...turn.ring().map((sample) => ({ ...sample, isRepeat: false, isTurn: true }))]) as [typeof ridden, typeof ridden];
    this.drawn = [...before.toReversed().map(reversed), ...ridden, ...after].map((sample, i) => ({ ...sample, distanceM: (i - before.length) * spacingM }));
  }

  /** The road at a distance from the start. On a loop, that may be more than one lap. */
  at(distanceM: number): RoadPoint {
    const count = this.samples.length;
    if (!this.isLoop) {
      if (distanceM < 0) return reversed(this.turns![0].link(-distanceM));
      if (distanceM === this.lengthM) return this.samples[count - 1]!;
      if (distanceM > this.lengthM) return this.turns![1].link(distanceM - this.lengthM);
    }
    // Not on a road from one place to another: there, a distance that is a rounding error short of the end would become the start.
    const lap = this.isLoop ? ((distanceM % this.lengthM) + this.lengthM) % this.lengthM : distanceM;
    const exact = (lap / this.lengthM) * (this.isLoop ? count : count - 1);
    const a = this.samples[Math.floor(exact) % count]!;
    const b = this.samples[(Math.floor(exact) + 1) % count]!;
    return between(a, b, exact - Math.floor(exact));
  }
}

/** How far the road turns from one place to the next, in radians: the short way round, to the left is more than 0. */
export const turnBetween = (a: RoadPoint, b: RoadPoint) => Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));

/** A place between two samples, with `part` from 0 to 1. The road bends from one to the other, and leaves both in their own direction. */
export function between(a: RoadPoint, b: RoadPoint, part: number): RoadPoint {
  const mix = (from: number, to: number) => from + (to - from) * part;
  const awayM = Math.hypot(b.east - a.east, b.north - a.north);
  const [leave, arrive] = [part * (1 - part) ** 2 * awayM, part ** 2 * (part - 1) * awayM];
  const near = part ** 2 * (3 - 2 * part);
  return {
    east: a.east + (b.east - a.east) * near + Math.cos(a.heading) * leave + Math.cos(b.heading) * arrive,
    north: a.north + (b.north - a.north) * near + Math.sin(a.heading) * leave + Math.sin(b.heading) * arrive,
    height: mix(a.height, b.height),
    heading: a.heading + turnBetween(a, b) * part,
    gradientPercent: mix(a.gradientPercent, b.gradientPercent),
  };
}

/** Where the road comes back over itself, gives it exactly the height it already has there. Returns where that is. */
function shareHeights(places: number[][], headings: number[], heights: number[]): boolean[] {
  const finder = new RoadFinder(places.map(([east, north]) => ({ east: east!, north: north! })), 20);
  return places.map(([east, north], i) => {
    const away = (j: number) => Math.hypot(places[j]![0]! - east!, places[j]![1]! - north!);
    const earlier = finder.within(east! - REPEAT_M, north! - REPEAT_M, east! + REPEAT_M, north! + REPEAT_M)
      .filter((j) => j < i - 1 && away(j) < REPEAT_M && Math.abs(Math.cos(headings[i]! - headings[j]!)) > 0.9 && Math.abs(heights[j]! - heights[i]!) < 2);
    if (earlier.length === 0) return false;
    const nearest = earlier.reduce((a, b) => (away(b) < away(a) ? b : a));
    const along = (east! - places[nearest]![0]!) * Math.cos(headings[nearest]!) + (north! - places[nearest]![1]!) * Math.sin(headings[nearest]!);
    const next = Math.max(0, nearest + Math.sign(along));
    const there = heights[nearest]! + (heights[next]! - heights[nearest]!) * Math.min(1, Math.abs(along) / SPACING_M);
    // The two sides of a tight hairpin come apart while they climb. That goes gradually, or the road would have a step.
    const part = Math.min(1, 2 - Math.abs(there - heights[i]!));
    if (part <= 0) return false;
    heights[i] = heights[i]! + (there - heights[i]!) * part;
    return part === 1;
  });
}

/** A point on the curve (Catmull-Rom) that passes through all points. */
function smoothPoint(points: number[][], index: number, t: number, isLoop: boolean): number[] {
  const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => points[isLoop ? (index + k + points.length) % points.length : Math.min(points.length - 1, Math.max(0, index + k))]!) as [number[], number[], number[], number[]];
  return p1.map((value, axis) => {
    const [a, c, d] = [p0[axis]!, p2[axis]!, p3[axis]!];
    return 0.5 * (2 * value + (c - a) * t + (2 * a - 5 * value + 4 * c - d) * t ** 2 + (3 * value - a - 3 * c + d) * t ** 3);
  });
}
