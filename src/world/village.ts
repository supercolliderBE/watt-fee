// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Building } from "../core/route/building.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";

const FROM_ROAD_M = 6.3; // from the middle of the road, so that signs have room
const MOST_MOVED_M = 5; // our road is wider than many real streets. A building that has to move more is left out
const WALL_STEP_M = 3;
const REACHES_M = [40, 150, 600]; // how far to look for the road, nearest first. Buildings further away are left out
const LARGEST_M = 60; // from the middle to the farthest corner, of nearly all buildings

type Flat = { east: number; north: number };
export type PlacedBuilding = Building & Flat & { radiusM: number };

/** The real buildings beside a road, sorted by the part of the road that they belong to. */
export class Village {
  private byStretch = new Map<number, PlacedBuilding[]>();
  private all: PlacedBuilding[] = [];
  private finder: RoadFinder;

  constructor(buildings: readonly Building[], road: Road, stretchSamples: number) {
    const roadFinder = new RoadFinder(road.drawn, 100);
    const nearest = (place: Flat, reachM: number, isNew: boolean) => {
      let [best, squared] = [-1, reachM ** 2];
      for (const i of roadFinder.within(place.east - reachM, place.north - reachM, place.east + reachM, place.north + reachM)) {
        const sample = road.drawn[i]!;
        const away = (sample.east - place.east) ** 2 + (sample.north - place.north) ** 2;
        if (away < squared && !(isNew && sample.isRepeat)) [best, squared] = [i, away];
      }
      return best < 0 ? undefined : { index: best, awayM: Math.sqrt(squared), sample: road.drawn[best]! };
    };
    /** How far the building has to go, and from which place on the road. */
    const conflict = (corners: Flat[]) => {
      let worst: { awayM: number; from: Flat; wall: Flat } | undefined;
      for (const wall of wallsOf(corners)) {
        const road = nearest(wall, FROM_ROAD_M, false);
        if (road && (!worst || road.awayM < worst.awayM)) worst = { awayM: road.awayM, from: road.sample, wall };
      }
      return worst;
    };
    for (const building of buildings) {
      let { corners } = building;
      let middle = middleOf(corners);
      let at: ReturnType<typeof nearest>;
      for (const reachM of REACHES_M) if ((at = nearest(middle, reachM, true))) break;
      if (!at) continue;
      const problem = conflict(corners);
      if (problem) {
        // Away from the road means towards the middle of the building, or it would go over to the other side.
        const [east, north] = [middle.east - problem.from.east, middle.north - problem.from.north];
        const [length, moveM] = [Math.hypot(east, north), FROM_ROAD_M - problem.awayM + 0.8];
        if (moveM > MOST_MOVED_M || length < 1) continue;
        corners = corners.map((corner) => ({ east: corner.east + (east / length) * moveM, north: corner.north + (north / length) * moveM }));
        if (conflict(corners)) continue;
        middle = middleOf(corners);
      }
      const radiusM = Math.max(...corners.map((corner) => Math.hypot(corner.east - middle.east, corner.north - middle.north)));
      const placed = { ...building, corners, ...middle, radiusM };
      const stretch = Math.floor(at.index / stretchSamples);
      const others = this.byStretch.get(stretch);
      if (others) others.push(placed);
      else this.byStretch.set(stretch, [placed]);
      this.all.push(placed);
    }
    this.finder = new RoadFinder(this.all, 50);
  }

  buildings(stretch: number): readonly PlacedBuilding[] {
    return this.byStretch.get(stretch) ?? [];
  }

  /** Whether there is room for something this wide. */
  isFree(east: number, north: number, wideM: number): boolean {
    const reach = LARGEST_M + wideM;
    return this.finder.within(east - reach, north - reach, east + reach, north + reach).every((i) => {
      const building = this.all[i]!;
      if (Math.hypot(building.east - east, building.north - north) > building.radiusM + wideM) return true;
      return !isInside(building.corners, east, north) && wallsOf(building.corners).every((wall) => Math.hypot(wall.east - east, wall.north - north) > wideM + 0.5);
    });
  }
}

const middleOf = (corners: Flat[]): Flat => ({
  east: corners.reduce((sum, { east }) => sum + east, 0) / corners.length, north: corners.reduce((sum, { north }) => sum + north, 0) / corners.length,
});

/** Places all along the walls. */
function wallsOf(corners: Flat[]): Flat[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const steps = Math.ceil(Math.hypot(b.east - a.east, b.north - a.north) / WALL_STEP_M);
    return Array.from({ length: steps }, (_, step) => ({ east: a.east + ((b.east - a.east) * step) / steps, north: a.north + ((b.north - a.north) * step) / steps }));
  });
}

function isInside(corners: Flat[], east: number, north: number): boolean {
  let inside = false;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    if (a.north > north !== b.north > north && east < a.east + ((north - a.north) / (b.north - a.north)) * (b.east - a.east)) inside = !inside;
  });
  return inside;
}
