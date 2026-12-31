// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { Land } from "./land.ts";
import { noise, randomNumbers } from "./random.ts";

const CRATER_M = 140; // from its middle to its edge
const CRATER_STREAMS = 7;
const STEP_M = 14; // between two places in a stream
const LONGEST_STEPS = 320;
const SHORTEST_STEPS = 5;
const STREAM_M = 16; // from the middle of a stream to its side
const MOST_WIDER = 9; // in land that is drawn in large cells
const WARM_M = 38; // the ground beside it is black and glows a little
const ROAD_CLEAR_M = 32; // from the middle of the road
const BESIDE_EVERY_M = 500; // along the road
const BESIDE_AWAY_M = [70, 170] as const;
const BESIDE_TRIES = 10;
const HIGH_PART = 0.35; // streams beside the road start this far up the climb
const BLACK_NEAR_M = [1500, 5000] as const; // from the crater

interface Hot { east: number; north: number }

/** Lava that comes out of the crater and out of cracks beside the road. It flows down the real land, never over a road, and stops before houses and water. */
export class Volcano {
  readonly crater: Hot & { height: number };
  /** Places along all streams. */
  readonly streams: readonly Hot[];
  private finder: RoadFinder;
  /** The same with fewer places in larger blocks, for land far away: looking for each of those among all would take seconds. */
  private farFinder: RoadFinder;

  constructor(crater: Hot, road: Road, land: Land, isFree: (east: number, north: number) => boolean) {
    this.crater = { ...crater, height: land.farHeightAt(crater.east, crater.north) };
    const roads = new RoadFinder(road.drawn, 25);
    const random = randomNumbers(77);
    const mayFlow = (east: number, north: number) => roads.isClear(east, north, ROAD_CLEAR_M) && land.coverAt(east, north) !== "water" && isFree(east, north);
    const streams: Hot[] = [];
    const flow = (start: Hot, towards: number) => {
      const stream = streamFrom(start, towards, (east, north) => land.farHeightAt(east, north), mayFlow);
      if (stream.length < SHORTEST_STEPS) return undefined;
      streams.push(...stream);
      return stream.at(-1)!;
    };
    for (let i = 0; i < CRATER_STREAMS; i++) {
      const angle = ((i + 0.6 * random()) / CRATER_STREAMS) * 2 * Math.PI;
      flow({ east: crater.east + CRATER_M * Math.cos(angle), north: crater.north + CRATER_M * Math.sin(angle) }, angle);
    }
    // The crater is often far from the road, so there are cracks closer by, above the road.
    const fromM = land.lowestM + HIGH_PART * (land.highestM - land.lowestM);
    for (let atM = BESIDE_EVERY_M / 2; atM < road.lengthM; atM += BESIDE_EVERY_M) {
      if (road.at(atM).height < fromM) continue;
      for (let i = 0; i < BESIDE_TRIES; i++) {
        const { east, north, height, heading } = road.at(atM + (random() - 0.5) * BESIDE_EVERY_M * 0.6);
        const angle = heading + (random() < 0.5 ? 1 : -1) * Math.PI / 2;
        const awayM = BESIDE_AWAY_M[0] + (BESIDE_AWAY_M[1] - BESIDE_AWAY_M[0]) * random();
        const start = { east: east + awayM * Math.cos(angle), north: north + awayM * Math.sin(angle) };
        const end = land.farHeightAt(start.east, start.north) > height + 4 && mayFlow(start.east, start.north) && flow(start, angle + Math.PI);
        if (!end) continue;
        // Where it reaches the road, it goes under it, and on at the other side.
        const near = roads.nearest(end.east, end.north, ROAD_CLEAR_M + STEP_M);
        if (near) {
          const across = road.drawn[near.index]!;
          const [x, y] = [(across.east - end.east) / near.awayM, (across.north - end.north) / near.awayM];
          flow({ east: across.east + (ROAD_CLEAR_M + 1) * x, north: across.north + (ROAD_CLEAR_M + 1) * y }, Math.atan2(y, x));
        }
        break;
      }
    }
    this.streams = streams;
    this.finder = new RoadFinder(streams, 40);
    this.farFinder = new RoadFinder(streams.filter((_, i) => i % 3 === 0), 200);
  }

  /** From 0 to 1: 1 in the middle of a stream, about a half at its side, and a little beside it. For land that is drawn in large cells, `cellM` makes a stream wide enough to be seen. */
  heatAt(east: number, north: number, cellM = 0): number {
    const wider = Math.min(MOST_WIDER, Math.max(1, cellM / STREAM_M));
    const near = (wider > 3 ? this.farFinder : this.finder).nearest(east, north, WARM_M * wider);
    const inStream = near ? 1 - near.awayM / (WARM_M * wider) : 0;
    const inCrater = Math.min(1, 1.6 * (1 - Math.hypot(east - this.crater.east, north - this.crater.north) / CRATER_M));
    return Math.max(0, inStream, inCrater);
  }

  /** From 0 to 1: how much of the bare land is black from old lava. Most near the crater, and further down there are lighter places. */
  blackAt(east: number, north: number): number {
    const [near, far] = BLACK_NEAR_M;
    const away = (Math.hypot(east - this.crater.east, north - this.crater.north) - near) / (far - near);
    return Math.min(1, Math.max(0.86, 1 - away) + 0.14 * noise(41, east / 420, north / 420));
  }
}

/** Goes down the land from a place, with a will to go straight on. Ends where it would go up, or may not flow. */
export function streamFrom(start: Hot, towards: number, heightAt: (east: number, north: number) => number, mayFlow: (east: number, north: number) => boolean): Hot[] {
  const stream: Hot[] = [];
  let [{ east, north }, heading] = [start, towards];
  let height = heightAt(east, north);
  while (stream.length < LONGEST_STEPS && mayFlow(east, north)) {
    stream.push({ east, north });
    let best: { east: number; north: number; heading: number; height: number; score: number } | undefined;
    for (let i = -5; i <= 5; i++) {
      const angle = heading + i * 0.25;
      const [e, n] = [east + STEP_M * Math.cos(angle), north + STEP_M * Math.sin(angle)];
      const there = heightAt(e, n);
      const score = there + 0.12 * Math.abs(i);
      if (!best || score < best.score) best = { east: e, north: n, heading: angle, height: there, score };
    }
    // Over a small bump it goes on.
    if (best!.height > height + 0.8) break;
    ({ east, north, heading, height } = best!);
  }
  return stream;
}
