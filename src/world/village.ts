// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Building } from "../core/route/building.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import { cornersOf, drawnBox } from "./house-box.ts";
import type { Landmark } from "./landmarks.ts";
import type { Flat } from "./shapes.ts";
import { STREET_PAVEMENT_M } from "./street.ts";
import type { Town } from "./town.ts";
import type { Ways } from "./ways.ts";

const FROM_ROAD_M = 6.3; // from the middle of the road, so that signs have room
const MOST_MOVED_M = 5; // our road is wider than many real streets. A building that has to move more is left out
const KEPT = 0.55; // of the real buildings, outside cities
const ALL_WITHIN_M = 180; // from the road in a city: all buildings. Further away they stand behind these
const ALL_IN_STREET_M = 60; // the same along a street that is as narrow as the real one
const ARCH_CLEAR_M = 12; // from the middle of the road below an arch
const WALL_STEP_M = 3;
const WALL_CLEAR_M = 0.6; // from the edge of the road, of the house as it is drawn
const USUAL_HALF_M = 3.5;
const MOST_CUT_M = 6; // off a house that would reach the road. One that needs more is left out
const SEEN_M = 600; // from the road; buildings further away are left out
const LARGEST_M = 60; // from the middle to the farthest corner, of nearly all buildings

/** `road` is the nearest place on the road, which its front looks at. */
export type PlacedBuilding = Building & Flat & { radiusM: number; road: Flat };

/** The real buildings beside a road, sorted by the part of the road that they belong to. */
export class Village {
  private byStretch = new Map<number, PlacedBuilding[]>();
  private all: PlacedBuilding[] = [];
  private finder: RoadFinder;
  private churches: PlacedBuilding[];
  private landmarks: readonly Landmark[];

  constructor(buildings: readonly Building[], road: Road, stretchSamples: number, arches: readonly Flat[] = [], ways?: Ways, town?: Town, landmarks: readonly Landmark[] = [], streetM?: number) {
    const fromRoadM = streetM === undefined ? FROM_ROAD_M : streetM / 2 + STREET_PAVEMENT_M;
    this.landmarks = landmarks;
    const roadFinder = new RoadFinder(road.drawn, 100);
    const nearest = (place: Flat, reachM: number, isNew: boolean) => {
      const found = roadFinder.nearest(place.east, place.north, reachM, (i) => !(isNew && road.drawn[i]!.isRepeat));
      return found && { ...found, sample: road.drawn[found.index]! };
    };
    /** How far a place is from the line between the samples of the road, which are some metres apart. */
    const awayFromRoad = (place: Flat, reachM: number) => {
      const found = roadFinder.nearest(place.east, place.north, reachM + 3);
      if (!found) return Infinity;
      return Math.min(...[-1, 0].map((step) => {
        const [a, b] = [road.drawn[found.index + step], road.drawn[found.index + step + 1]];
        if (!a || !b) return found.awayM;
        const [east, north] = [b.east - a.east, b.north - a.north];
        const part = Math.min(1, Math.max(0, ((place.east - a.east) * east + (place.north - a.north) * north) / (east ** 2 + north ** 2 || 1)));
        return Math.hypot(place.east - a.east - part * east, place.north - a.north - part * north);
      }));
    };
    const clearM = (streetM === undefined ? USUAL_HALF_M : streetM / 2) + WALL_CLEAR_M;
    /** A house is drawn as a rectangle, which can reach the road where its outline does not. Then a piece is cut off. Undefined if that does not help. */
    const keptOffRoad = (corners: Flat[]): Flat[] | undefined => {
      const box = drawnBox(corners);
      const isClear = (shape: Flat[]) => wallsOf(shape, 1).every((wall) => awayFromRoad(wall, clearM) >= clearM);
      if (isClear(box.isWhole ? cornersOf(box) : corners)) return corners;
      for (let cutM = 0.5; cutM <= MOST_CUT_M; cutM += 0.5) {
        for (let side = 0; side < 4; side++) {
          if ((side < 2 ? box.long : box.deep) - cutM < 3) continue;
          const shape = cornersOf(box, [0, 1, 2, 3].map((i) => (i === side ? cutM : 0)));
          if (isClear(shape)) return shape;
        }
      }
      return undefined;
    };
    /** How far the building has to go, and from which place on the road. */
    const conflict = (corners: Flat[]) => {
      let worst: { awayM: number; from: Flat; wall: Flat } | undefined;
      for (const wall of wallsOf(corners)) {
        const road = nearest(wall, fromRoadM, false);
        if (road && (!worst || road.awayM < worst.awayM)) worst = { awayM: road.awayM, from: road.sample, wall };
      }
      return worst;
    };
    const placed: PlacedBuilding[] = [];
    const inCity: PlacedBuilding[] = [];
    for (const building of buildings) {
      let { corners } = building;
      if (corners.some((corner) => this.isOnLandmark(corner, 0))) continue;
      let middle = middleOf(corners);
      const at = nearest(middle, SEEN_M, true);
      if (!at) continue;
      const problem = conflict(corners);
      if (problem) {
        // Away from the road means towards the middle of the building, or it would go over to the other side.
        const [east, north] = [middle.east - problem.from.east, middle.north - problem.from.north];
        const [length, moveM] = [Math.hypot(east, north), fromRoadM - problem.awayM + 0.8];
        if (moveM > MOST_MOVED_M || length < 1) continue;
        corners = corners.map((corner) => ({ east: corner.east + (east / length) * moveM, north: corner.north + (north / length) * moveM }));
        if (conflict(corners)) continue;
        middle = middleOf(corners);
      }
      if (at.awayM < LARGEST_M + clearM) {
        const kept = keptOffRoad(corners);
        if (!kept) continue;
        if (kept !== corners) [corners, middle] = [kept, middleOf(kept)];
      }
      const radiusM = Math.max(...corners.map((corner) => Math.hypot(corner.east - middle.east, corner.north - middle.north)));
      if (arches.some((arch) => Math.hypot(arch.east - middle.east, arch.north - middle.north) < 60 && !isApart(corners, arch, ARCH_CLEAR_M))) continue;
      if (ways && ![middle, ...wallsOf(corners)].every(({ east, north }) => ways.isFree(east, north, -0.3))) continue; // on a side road or in a river
      const isAllShown = (at.awayM < ALL_WITHIN_M && town?.isCity(middle.east, middle.north)) || (streetM !== undefined && at.awayM < ALL_IN_STREET_M);
      (isAllShown ? inCity : placed).push({ ...building, corners, ...middle, radiusM, road: at.sample });
    }
    for (const building of [...inCity, ...thinned(placed)]) {
      const at = nearest(building, SEEN_M * 1.1, true);
      if (!at) continue;
      const stretch = Math.floor(at.index / stretchSamples);
      const others = this.byStretch.get(stretch);
      if (others) others.push(building);
      else this.byStretch.set(stretch, [building]);
      this.all.push(building);
    }
    this.finder = new RoadFinder(this.all, 50);
    this.churches = this.all.filter(({ isChurch }) => isChurch);
  }

  buildings(stretch: number): readonly PlacedBuilding[] {
    return this.byStretch.get(stretch) ?? [];
  }

  /** Places all along the walls of all buildings. */
  walls(): Flat[] {
    return this.all.flatMap(({ corners }) => wallsOf(corners));
  }

  /** Whether at least this many buildings have their middle near a place. */
  hasMany(count: number, { east, north }: Flat, reachM: number): boolean {
    let found = 0;
    return !this.finder.every(east - reachM, north - reachM, east + reachM, north + reachM, (i) => {
      const building = this.all[i]!;
      if (Math.hypot(building.east - east, building.north - north) < reachM) found++;
      return found < count;
    });
  }

  /** How far the nearest church is. */
  churchAwayM({ east, north }: Flat): number {
    return Math.min(...this.churches.map((church) => Math.hypot(church.east - east, church.north - north)));
  }

  private isOnLandmark({ east, north }: Flat, wideM: number): boolean {
    return this.landmarks.some((landmark) => landmark.clearM > 0 && Math.hypot(landmark.east - east, landmark.north - north) < landmark.clearM + wideM);
  }

  /** Whether there is room for something this wide. */
  isFree(east: number, north: number, wideM: number): boolean {
    if (this.isOnLandmark({ east, north }, wideM)) return false;
    const reach = LARGEST_M + wideM;
    return this.finder.every(east - reach, north - reach, east + reach, north + reach, (i) => {
      const building = this.all[i]!;
      if (Math.hypot(building.east - east, building.north - north) > building.radiusM + wideM) return true;
      return isApart(building.corners, { east, north }, wideM + 0.5);
    });
  }
}

/**
 * Only outside cities. Real villages are so full that they leave no air beside our wide road, so only a part of the buildings stays: those
 * with some room around them. Lonely farms and churches stay. The same buildings always give the same choice.
 */
function thinned(all: PlacedBuilding[]): PlacedBuilding[] {
  const some = ({ east, north }: Flat) => { const x = Math.sin(east * 12.9898 + north * 78.233) * 43758.5453; return x - Math.floor(x); };
  const order = all.map((building) => ({ building, turn: building.isChurch ? -1 : some(building) })).sort((a, b) => a.turn - b.turn).map(({ building }) => building);
  const finder = new RoadFinder(order, 50);
  const withRoom = (gapM: number) => {
    const isKept = new Array<boolean>(order.length).fill(false);
    order.forEach((building, i) => {
      const reach = building.radiusM + LARGEST_M + gapM;
      isKept[i] = building.isChurch || finder.every(building.east - reach, building.north - reach, building.east + reach, building.north + reach,
        (j) => !isKept[j] || Math.hypot(order[j]!.east - building.east, order[j]!.north - building.north) > 0.8 * (order[j]!.radiusM + building.radiusM) + gapM);
    });
    return order.filter((_, i) => isKept[i]);
  };
  // Looks for the room that keeps just enough of them.
  let [low, high] = [-20, 40];
  for (let i = 0; i < 7; i++) {
    const middle = (low + high) / 2;
    if (withRoom(middle).length > KEPT * order.length) low = middle;
    else high = middle;
  }
  return withRoom(low);
}

/** Whether a place is outside a building, and this far from its walls. */
const isApart = (corners: Flat[], { east, north }: Flat, clearM: number) =>
  !isInside(corners, east, north) && wallsOf(corners).every((wall) => Math.hypot(wall.east - east, wall.north - north) > clearM);

const middleOf = (corners: Flat[]): Flat => ({
  east: corners.reduce((sum, { east }) => sum + east, 0) / corners.length, north: corners.reduce((sum, { north }) => sum + north, 0) / corners.length,
});

/** Places all along the walls. */
function wallsOf(corners: Flat[], stepM = WALL_STEP_M): Flat[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const steps = Math.ceil(Math.hypot(b.east - a.east, b.north - a.north) / stepM);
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
