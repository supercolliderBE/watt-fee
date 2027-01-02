// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { WidthList } from "../core/route/width.ts";
import { widthAt } from "../core/route/width.ts";
import type { Flat } from "./shapes.ts";

export const USUAL_WIDTH_M = 7;
/** Between the kerb and a house there is at least this. */
export const STREET_PAVEMENT_M = 1;
const MOST_PAVEMENT_M = 2.8;
const TOWN_PAVEMENT_M = 2.6;
const JOINED = 8; // samples: a shorter gap between two pavements is paved too
const EVEN = 2; // samples to both sides, over which the width of a pavement changes
const GOES_ON = 3; // samples: a pavement goes on past a house, to the next one
const WIDENS = 4; // samples to both sides, over which the width of the road changes
const MOUTH_M = 26; // from the middle of a roundabout: from here, the road to it is as wide as usual

/** How wide the road is at each place, and where there is a pavement beside it. */
export class Street {
  /** Whether it is an old street, with small stones and without lines. */
  readonly isOld: boolean;
  private road: Road;
  private finder: RoadFinder;
  /** For each of `road.drawn`. */
  private halves: number[];
  /** The same, on the left and on the right: from the middle to the end of the pavement, or 0. */
  private outer: readonly [left: number[], right: number[]];

  /** `isUsual` is for places where the road has to be as wide as usual, such as tunnels. */
  constructor(road: Road, widths: WidthList, isOld = false, isUsual: (sample: number) => boolean = () => false) {
    const { drawn, lengthM, turns } = road;
    this.road = road;
    this.isOld = isOld;
    this.finder = new RoadFinder(drawn, 25);
    const wanted = drawn.map(({ distanceM }, i) => (isUsual(i) ? USUAL_WIDTH_M : widthAt(widths, Math.max(0, Math.min(lengthM, distanceM)))) / 2);
    this.halves = drawn.map(({ distanceM }, i) => {
      if (isUsual(i)) return USUAL_WIDTH_M / 2;
      let sum = 0;
      for (let k = -WIDENS; k <= WIDENS; k++) sum += wanted[road.isLoop ? (i + k + drawn.length) % drawn.length : Math.max(0, Math.min(drawn.length - 1, i + k))]!;
      const halfM = sum / (2 * WIDENS + 1);
      const beyondM = Math.max(-distanceM, distanceM - lengthM);
      const turn = turns?.[distanceM < 0 ? 0 : 1];
      return turn && beyondM > 0 ? halfM + (USUAL_WIDTH_M / 2 - halfM) * Math.min(1, beyondM / Math.max(1, turn.linkM - MOUTH_M)) : halfM;
    });
    this.outer = [drawn.map(() => 0), drawn.map(() => 0)];
  }

  /** From the middle of the road to its edge. Counts on round a loop. */
  halfAt(sample: number): number {
    return this.halves[((sample % this.halves.length) + this.halves.length) % this.halves.length]!;
  }

  /** The same at a distance from the start, which may be before it. */
  halfNear(distanceM: number): number {
    const [first, second] = this.road.drawn;
    const at = (distanceM - first!.distanceM) / (second!.distanceM - first!.distanceM);
    const i = Math.floor(at + 1e-6);
    return this.halfAt(i) + (this.halfAt(i + 1) - this.halfAt(i)) * Math.max(0, at - i);
  }

  /** How much closer to the middle everything stands than beside a road of the usual width. Below 0 beside a wider one. */
  lessAt(sample: number): number {
    return USUAL_WIDTH_M / 2 - this.halfAt(sample);
  }

  /** The same for a place beside the road. */
  lessNear({ east, north }: Flat): number {
    const found = this.finder.nearest(east, north, 30);
    return found ? this.lessAt(found.index) : 0;
  }

  /** The sample at a distance from the start, which may be before it. */
  sampleAt(distanceM: number): number {
    const [first, second] = this.road.drawn;
    return Math.max(0, Math.min(this.road.drawn.length - 1, Math.round((distanceM - first!.distanceM) / (second!.distanceM - first!.distanceM))));
  }

  /** Where houses stand beside the road, there is a pavement up to their walls. Towns have one everywhere, and a lonely farm has none: `isVillage`. Cars stand on it at `bays`, so there it is wider. */
  pave(walls: Iterable<Flat>, isTown: (place: Flat) => boolean, isVillage: (place: Flat) => boolean, bays: readonly Flat[] = []): void {
    const { drawn } = this.road;
    const nearest = [0, 1].map(() => drawn.map(() => Infinity)) as [number[], number[]];
    for (const wall of walls) {
      const found = this.finder.nearest(wall.east, wall.north, 9);
      if (!found || drawn[found.index]!.isTurn) continue;
      const rightM = this.rightOf(wall, found.index);
      if (Math.abs(rightM) > this.halfAt(found.index) + MOST_PAVEMENT_M) continue;
      const side = nearest[rightM < 0 ? 0 : 1];
      side[found.index] = Math.min(side[found.index]!, Math.abs(rightM));
    }
    for (const bay of bays) {
      const found = this.finder.nearest(bay.east, bay.north, 9);
      if (found) nearest[this.rightOf(bay, found.index) < 0 ? 0 : 1][found.index] = Math.abs(this.rightOf(bay, found.index));
    }
    const hasHouses = drawn.map((place, i) => (nearest[0][i]! < Infinity || nearest[1][i]! < Infinity) && (this.isOld || isVillage(place)));
    this.outer = nearest.map((side) => {
      const wanted = side.map((_, i) => {
        if (drawn[i]!.isTurn) return 0;
        const halfM = this.halfAt(i);
        for (let away = 0; away <= GOES_ON; away++) {
          const at = [i - away, i + away].filter((k) => hasHouses[k] && side[k]! < Infinity);
          if (at.length > 0) return Math.max(halfM + STREET_PAVEMENT_M, away === 0 ? side[i]! : 0) + 0.2;
        }
        return !this.isOld && isTown(drawn[i]!) ? halfM + TOWN_PAVEMENT_M : 0;
      });
      for (let i = 1, last = wanted[0] ? 0 : -Infinity; i < wanted.length; i++) {
        if (!wanted[i]) continue;
        if (i - last <= JOINED) for (let k = last + 1; k < i; k++) wanted[k] = this.halfAt(k) + STREET_PAVEMENT_M + 0.2;
        last = i;
      }
      return wanted.map((outerM, i) => {
        if (!outerM) return 0;
        let [sum, count] = [0, 0];
        for (let k = Math.max(0, i - EVEN); k <= Math.min(wanted.length - 1, i + EVEN); k++) if (wanted[k]) [sum, count] = [sum + wanted[k]!, count + 1];
        return sum / count;
      });
    }) as [number[], number[]];
  }

  /** From the middle of the road to the end of the pavement on the left (-1) or right (1), or 0 without one. */
  pavementTo(sample: number, faces: number): number {
    return this.outer[faces < 0 ? 0 : 1][sample % this.road.drawn.length] ?? 0;
  }

  /** Whether a place is on a pavement, or this close to one. */
  isPaved(place: Flat, wideM = 0.05): boolean {
    const found = this.finder.nearest(place.east, place.north, 9);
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
