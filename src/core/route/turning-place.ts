// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RoadFinder } from "./road-finder.ts";
import type { RoadPoint } from "./route.ts";

/** From the middle of a roundabout to the middle of its road. */
export const RING_M = 12;
export const RING_SAMPLES = 15; // about 5 m apart, as on the road
const SPACING_M = 5;
// Where riders keep right, they bend off to the right by 60 degrees, go round to the left by 300, and bend back to the right. Where they keep left, all of that is mirrored.
const BEND_OFF = Math.PI / 3;
/** From where riders leave the middle of the road, to the middle of the roundabout. */
const LEAVE_M = 2 * RING_M * Math.sin(BEND_OFF);
const AROUND_M = RING_M * 7 * BEND_OFF;
/** Ways to lay the road to it: how long, and how far it turns. The first that leaves other roads free is taken. */
const LINKS = [[40, 0], ...[[40, 0.5], [40, 1], [60, 1.5], [60, 2], [80, 2.5], [80, 3]].flatMap(([lengthM, turn]) => [[lengthM!, turn!], [lengthM!, -turn!]]), [60, 0], [80, 0], [110, 0]] as [number, number][];
const RING_CLEAR_M = 21; // from the middle of the roundabout to the middle of another road
const LINK_CLEAR_M = 8;
const SAME_ROAD = 14; // samples from the end

/** A roundabout past the end of a road, where riders turn round to ride back. */
export class TurningPlace {
  readonly east: number;
  readonly north: number;
  readonly height: number;
  /** In which direction riders come to it. */
  readonly heading: number;
  /** The way over it, from the end of the road and back to there. */
  readonly lengthM: number;
  /** From the end of the road to the middle of the roundabout. */
  readonly linkM: number;
  /** Of the road to it, every 5 m from the end. Changes where that lies on another road. */
  readonly linkHeights: number[];
  /** 1 where riders keep right, and -1 where they keep left. */
  readonly side: 1 | -1;
  private end: RoadPoint;
  private turn: number;

  /** `end` looks away from the road. */
  constructor(end: RoadPoint, linkM: number, turn: number, side: 1 | -1 = 1) {
    this.side = side;
    this.end = { ...end, gradientPercent: 0 };
    this.linkM = linkM;
    this.turn = turn;
    this.linkHeights = [end.height];
    this.height = end.height;
    this.lengthM = 2 * (linkM - LEAVE_M) + AROUND_M;
    ({ east: this.east, north: this.north, heading: this.heading } = this.link(linkM));
  }

  /** The road to the roundabout, at a distance from the end of the road. */
  link(distanceM: number): RoadPoint {
    const bendM = this.bendFromM;
    const last = this.linkHeights.length - 1;
    const exact = Math.min(last, distanceM / SPACING_M);
    const [a, b] = [this.linkHeights[Math.floor(exact)]!, this.linkHeights[Math.min(last, Math.floor(exact) + 1)]!];
    const height = a + (b - a) * (exact - Math.floor(exact));
    return { ...along(along(this.end, Math.min(bendM, distanceM), this.turn / bendM), Math.max(0, distanceM - bendM), 0), height };
  }

  /** Where riders are after a distance from the end of the road, and which way they go. It is the middle of the road that they keep beside. */
  at(distanceM: number): RoadPoint {
    const straightM = this.bendFromM;
    if (distanceM <= straightM) return this.link(distanceM);
    if (distanceM >= this.lengthM - straightM) return reversed(this.link(this.lengthM - distanceM));
    let here = { ...this.link(straightM), height: this.height };
    let leftM = distanceM - straightM;
    for (const [lengthM, bend] of [[BEND_OFF * RING_M, -1 / RING_M], [5 * BEND_OFF * RING_M, 1 / RING_M], [BEND_OFF * RING_M, -1 / RING_M]] as const) {
      here = along(here, Math.min(leftM, lengthM), bend * this.side);
      leftM = Math.max(0, leftM - lengthM);
    }
    return here;
  }

  /** Where riders start to steer round the roundabout, for which they have to be slow. */
  get bendFromM(): number {
    return this.linkM - LEAVE_M;
  }

  isBend(distanceM: number): boolean {
    return distanceM >= this.bendFromM && distanceM < this.lengthM - this.bendFromM;
  }

  /** The road around the middle, from where the road comes to it. */
  ring(): RoadPoint[] {
    return Array.from({ length: RING_SAMPLES }, (_, i) => {
      const angle = this.heading + Math.PI + (i * 2 * Math.PI) / RING_SAMPLES;
      return { east: this.east + RING_M * Math.cos(angle), north: this.north + RING_M * Math.sin(angle), height: this.height, heading: angle + Math.PI / 2, gradientPercent: 0 };
    });
  }
}

/** Finds a place for a roundabout past the end of a road. `index` is that of the end, and `other` is the roundabout at the other end. */
export function turningPlace(end: RoadPoint, index: number, road: RoadFinder, side: 1 | -1, other?: TurningPlace): TurningPlace {
  let best: { place: TurningPlace; score: number } | undefined;
  for (const [linkM, turn] of LINKS) {
    const place = new TurningPlace(end, linkM, turn, side);
    const fromOther = ({ east, north }: { east: number; north: number }) => (other ? Math.hypot(east - other.east, north - other.north) : Infinity) - RING_M;
    const ringM = Math.min(RING_CLEAR_M, fromOther(place) - 4, road.nearest(place.east, place.north, RING_CLEAR_M)?.awayM ?? Infinity);
    let nearM = LINK_CLEAR_M;
    for (let at = SPACING_M; at < linkM - RING_M; at += SPACING_M) {
      const { east, north } = place.link(at);
      nearM = Math.min(nearM, fromOther({ east, north }), road.nearest(east, north, LINK_CLEAR_M, (i) => Math.abs(i - index) > SAME_ROAD)?.awayM ?? Infinity);
    }
    const score = ringM * 10 + nearM;
    if (!best || score > best.score) best = { place, score };
    if (ringM >= RING_CLEAR_M && nearM >= LINK_CLEAR_M) break;
  }
  return best!.place;
}

/** The same place, for who goes the other way. */
export const reversed = <Point extends RoadPoint>(point: Point): Point => ({ ...point, heading: point.heading + Math.PI, gradientPercent: -point.gradientPercent });

/** Goes on from a place, with a steady bend: 1 / radius, and more than 0 is to the left. */
function along(from: RoadPoint, distanceM: number, bend: number): RoadPoint {
  const heading = from.heading + bend * distanceM;
  const [east, north] = bend === 0 ? [Math.cos(heading) * distanceM, Math.sin(heading) * distanceM]
    : [(Math.sin(heading) - Math.sin(from.heading)) / bend, (Math.cos(from.heading) - Math.cos(heading)) / bend];
  return { ...from, east: from.east + east, north: from.north + north, heading };
}
