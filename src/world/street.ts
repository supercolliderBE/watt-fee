// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { Flat } from "./shapes.ts";

/** Between the kerb and a house there is at least this. */
export const STREET_PAVEMENT_M = 1;
const MOST_PAVEMENT_M = 2.8;
const GOES_ON = 3; // samples: a pavement goes on past a house, to the next one

/** A road that is as narrow as the real one. It has a pavement where houses stand beside it, which goes up to their walls. */
export class Street {
  readonly halfM: number;
  /** How much closer to the middle everything beside it stands than beside a usual road. */
  readonly lessM: number;
  private road: Road;
  private finder: RoadFinder;
  /** For each of `road.drawn`, on the left and on the right: from the middle to the end of the pavement, or 0. */
  private outer: readonly [left: number[], right: number[]];

  constructor(widthM: number, usualM: number, road: Road, walls: Iterable<Flat>) {
    this.road = road;
    this.halfM = widthM / 2;
    this.lessM = (usualM - widthM) / 2;
    this.finder = new RoadFinder(road.drawn, 25);
    const reachM = this.halfM + MOST_PAVEMENT_M;
    const nearest = [0, 1].map(() => road.drawn.map(() => Infinity)) as [number[], number[]];
    for (const wall of walls) {
      const found = this.finder.nearest(wall.east, wall.north, reachM);
      if (!found || road.drawn[found.index]!.isTurn) continue;
      const rightM = this.rightOf(wall, found.index);
      const side = nearest[rightM < 0 ? 0 : 1];
      side[found.index] = Math.min(side[found.index]!, Math.abs(rightM));
    }
    this.outer = nearest.map((side) => side.map((_, i) => {
      for (let away = 0; away <= GOES_ON; away++) {
        const wallM = Math.min(side[i - away] ?? Infinity, side[i + away] ?? Infinity);
        if (wallM < Infinity) return Math.max(this.halfM + STREET_PAVEMENT_M, away === 0 ? wallM : 0) + 0.2;
      }
      return 0;
    })) as [number[], number[]];
  }

  /** From the middle of the road to the end of the pavement on the left (-1) or right (1), or 0 without one. */
  pavementTo(sample: number, faces: number): number {
    return this.outer[faces < 0 ? 0 : 1][sample % this.road.drawn.length] ?? 0;
  }

  /** Whether a place is on a pavement, or this close to one. */
  isPaved(place: Flat, wideM = 0.3): boolean {
    const found = this.finder.nearest(place.east, place.north, this.halfM + MOST_PAVEMENT_M + 1);
    if (!found) return false;
    const rightM = this.rightOf(place, found.index);
    const outerM = this.outer[rightM < 0 ? 0 : 1][found.index]!;
    return outerM > 0 && Math.abs(rightM) < outerM + wideM;
  }

  /** How far to the right of the middle of the road a place is, straight across it. */
  private rightOf({ east, north }: Flat, index: number): number {
    const at = this.road.drawn[index]!;
    return (east - at.east) * Math.sin(at.heading) - (north - at.north) * Math.cos(at.heading);
  }
}
