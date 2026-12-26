// SPDX-License-Identifier: AGPL-3.0-or-later

/** The route file format. Positions are in metres: east, north and height. */
export interface Route {
  format: "watt-fee-route";
  version: 1;
  id: string;
  name: string;
  /** Decides where trees and hills beside the road go: the same seed gives the same world. */
  seed: number;
  generatorVersion: 1;
  /** Appearance only (SPEC.md 1.6). Not used yet. */
  setting: { region?: string; terrain?: string; season?: string };
  /** For now, every route has one segment, and it is a loop. */
  segments: { id: string; isLoop: true; points: [east: number, north: number, height: number][] }[];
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
const PIECES = 40; // between two points of the route, to measure its length
const SMOOTH_SAMPLES = 6; // on each side: 30 m

/** A smooth road through the points of a segment, which can be looked up by distance. */
export class Road {
  readonly lengthM: number;
  readonly samples: readonly RoadPoint[];

  constructor(points: Route["segments"][number]["points"]) {
    const curve: { at: number; place: number[] }[] = [];
    let lengthM = 0;
    let previous: number[] | undefined;
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < PIECES; j++) {
        const place = smoothPoint(points, i, j / PIECES);
        if (previous) lengthM += Math.hypot(place[0]! - previous[0]!, place[1]! - previous[1]!);
        curve.push({ at: lengthM, place });
        previous = place;
      }
    }
    const first = curve[0]!.place;
    lengthM += Math.hypot(first[0]! - previous![0]!, first[1]! - previous![1]!);
    curve.push({ at: lengthM, place: first });
    this.lengthM = lengthM;

    const count = Math.round(lengthM / SPACING_M);
    const places: number[][] = [];
    for (let i = 0, c = 0; i < count; i++) {
      const at = (i / count) * lengthM;
      while (curve[c + 1]!.at < at) c++;
      const [from, to] = [curve[c]!, curve[c + 1]!];
      const part = to.at > from.at ? (at - from.at) / (to.at - from.at) : 0;
      places.push(from.place.map((value, axis) => value + (to.place[axis]! - value) * part));
    }
    const around = (i: number) => places[(i + count) % count]!;
    const heights = places.map((_, i) => {
      let sum = 0;
      for (let k = -SMOOTH_SAMPLES; k <= SMOOTH_SAMPLES; k++) sum += around(i + k)[2]!;
      return sum / (2 * SMOOTH_SAMPLES + 1);
    });
    this.samples = places.map(([east, north], i) => {
      const [before, after] = [around(i - 1), around(i + 1)];
      const rise = heights[(i + 1) % count]! - heights[(i - 1 + count) % count]!;
      return {
        east: east!, north: north!, height: heights[i]!,
        heading: Math.atan2(after[1]! - before[1]!, after[0]! - before[0]!),
        gradientPercent: (rise / ((2 * lengthM) / count)) * 100,
      };
    });
  }

  /** The road at a distance from the start. The road is a loop, so any distance is on it. */
  at(distanceM: number): RoadPoint {
    const count = this.samples.length;
    const lap = ((distanceM % this.lengthM) + this.lengthM) % this.lengthM;
    const exact = (lap / this.lengthM) * count;
    const a = this.samples[Math.floor(exact) % count]!;
    const b = this.samples[(Math.floor(exact) + 1) % count]!;
    const part = exact - Math.floor(exact);
    const mix = (from: number, to: number) => from + (to - from) * part;
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)); // the short way round
    return {
      east: mix(a.east, b.east), north: mix(a.north, b.north), height: mix(a.height, b.height),
      heading: a.heading + turn * part,
      gradientPercent: mix(a.gradientPercent, b.gradientPercent),
    };
  }
}

/** A point on the curve (Catmull-Rom) that passes through all points and closes the loop. */
function smoothPoint(points: number[][], index: number, t: number): number[] {
  const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => points[(index + k + points.length) % points.length]!) as [number[], number[], number[], number[]];
  return p1.map((value, axis) => {
    const [a, c, d] = [p0[axis]!, p2[axis]!, p3[axis]!];
    return 0.5 * (2 * value + (c - a) * t + (2 * a - 5 * value + 4 * c - d) * t ** 2 + (3 * value - a - 3 * c + d) * t ** 3);
  });
}
