// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Building } from "../core/route/building.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road, RoadPoint } from "../core/route/route.ts";
import { cornersOf, drawnBox } from "./house-box.ts";
import type { Landmark } from "./landmarks.ts";
import type { Flat } from "./shapes.ts";
import { type Street, STREET_PAVEMENT_M, USUAL_WIDTH_M } from "./street.ts";
import type { Ways } from "./ways.ts";

const MOST_MOVED_M = 5; // a building that has to move more to leave the road free is left out
const KEPT = 0.55; // of the real buildings far from the road
const ALL_WITHIN_M = 180; // from the road: all buildings. Further away they stand behind these
const ARCH_CLEAR_M = 12; // from the middle of the road below an arch
const WALL_STEP_M = 3;
const BESIDE_M = 12; // from the middle of the road: what is further away is not in the way
const WALL_CLEAR_M = 0.6; // from the edge of the road, of the house as it is drawn
const MOST_CUT_M = 6; // off a house that would reach the road. One that needs more is left out
const SEEN_M = 600; // from the road; buildings further away are left out
const [CELL_M, JOINED_M] = [12, 0.6]; // walls this close to another building are joined to it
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
  private cells: Map<string, PlacedBuilding[]> | undefined;

  constructor(buildings: readonly Building[], road: Road, stretchSamples: number, arches: readonly Flat[] = [], ways?: Ways, landmarks: readonly Landmark[] = [], street?: Street) {
    /** At a sample of the road: from its middle to its edge. */
    const halfAt = (index: number) => street?.halfAt(index) ?? USUAL_WIDTH_M / 2;
    this.landmarks = landmarks;
    const roadFinder = new RoadFinder(road.drawn, 100);
    const nearest = (place: Flat, reachM: number, isNew: boolean) => {
      const found = roadFinder.nearest(place.east, place.north, reachM, (i) => !(isNew && road.drawn[i]!.isRepeat));
      return found && { ...found, sample: road.drawn[found.index]! };
    };
    /** How far a place is from the edge of the road, and from which sample. Measured to the line between the samples, which are some metres apart. */
    const besideRoad = (place: Flat): { awayM: number; index: number } | undefined => {
      const found = roadFinder.nearest(place.east, place.north, BESIDE_M);
      if (!found) return undefined;
      const aways = [-1, 0].map((step) => {
        const [a, b] = [road.drawn[found.index + step], road.drawn[found.index + step + 1]];
        if (!a || !b) return found.awayM;
        const [east, north] = [b.east - a.east, b.north - a.north];
        const part = Math.min(1, Math.max(0, ((place.east - a.east) * east + (place.north - a.north) * north) / (east ** 2 + north ** 2 || 1)));
        return Math.hypot(place.east - a.east - part * east, place.north - a.north - part * north);
      });
      return { awayM: Math.min(...aways) - halfAt(found.index), index: found.index };
    };
    /** A house is drawn as a rectangle, which can reach the road where its outline does not. Then a piece is cut off. Undefined if that does not help. */
    const keptOffRoad = (corners: Flat[]): Flat[] | undefined => {
      const box = drawnBox(corners);
      const isClear = (shape: Flat[]) => wallsOf(shape, 1).every((wall) => (besideRoad(wall)?.awayM ?? Infinity) >= WALL_CLEAR_M);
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
      let worst: { awayM: number; from: RoadPoint } | undefined;
      for (const wall of wallsOf(corners)) {
        const beside = besideRoad(wall);
        if (beside && beside.awayM < STREET_PAVEMENT_M && (!worst || beside.awayM < worst.awayM)) worst = { awayM: beside.awayM, from: road.drawn[beside.index]! };
      }
      return worst;
    };
    const placed: PlacedBuilding[] = [];
    const nearby: PlacedBuilding[] = [];
    for (const building of buildings) {
      let { corners } = building;
      if (corners.some((corner) => this.isOnLandmark(corner, 0))) continue;
      let middle = middleOf(corners);
      const at = nearest(middle, SEEN_M, true);
      if (!at) continue;
      const isNear = at.awayM < LARGEST_M + BESIDE_M;
      const problem = isNear ? conflict(corners) : undefined;
      if (problem) {
        // Straight away from the road, to the side where the middle of the building is.
        const [sin, cos] = [Math.sin(problem.from.heading), Math.cos(problem.from.heading)];
        const side = Math.sign((middle.east - problem.from.east) * sin - (middle.north - problem.from.north) * cos);
        const moveM = STREET_PAVEMENT_M - problem.awayM + 0.1;
        if (moveM > MOST_MOVED_M) continue;
        corners = corners.map((corner) => ({ east: corner.east + sin * side * moveM, north: corner.north - cos * side * moveM }));
        if (conflict(corners)) continue;
        middle = middleOf(corners);
      }
      if (isNear) {
        const kept = keptOffRoad(corners);
        if (!kept) continue;
        if (kept !== corners) [corners, middle] = [kept, middleOf(kept)];
      }
      const radiusM = Math.max(...corners.map((corner) => Math.hypot(corner.east - middle.east, corner.north - middle.north)));
      if (arches.some((arch) => Math.hypot(arch.east - middle.east, arch.north - middle.north) < 60 && !isApart(corners, arch, ARCH_CLEAR_M))) continue;
      if (ways && ![middle, ...wallsOf(corners)].every(({ east, north }) => ways.isFree(east, north, -0.3))) continue; // on a side road or in a river
      (at.awayM < ALL_WITHIN_M ? nearby : placed).push({ ...building, corners, ...middle, radiusM, road: at.sample });
    }
    for (const building of [...nearby, ...thinned(placed)]) {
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

  /** The middles of the walls that a building shares with others, as in a row of houses. */
  joinsOf(building: PlacedBuilding): Flat[] {
    if (!this.cells) {
      this.cells = new Map();
      for (const one of this.all) {
        const [easts, norths] = [one.corners.map(({ east }) => east), one.corners.map(({ north }) => north)];
        for (let x = Math.floor(Math.min(...easts) / CELL_M); x <= Math.floor(Math.max(...easts) / CELL_M); x++) {
          for (let y = Math.floor(Math.min(...norths) / CELL_M); y <= Math.floor(Math.max(...norths) / CELL_M); y++) {
            const cell = this.cells.get(`${x} ${y}`);
            if (cell) cell.push(one);
            else this.cells.set(`${x} ${y}`, [one]);
          }
        }
      }
    }
    return building.corners.flatMap((a, i) => {
      const b = building.corners[(i + 1) % building.corners.length]!;
      const length = Math.hypot(b.east - a.east, b.north - a.north);
      if (length < 2.5) return [];
      const middle = { east: (a.east + b.east) / 2, north: (a.north + b.north) / 2 };
      const [east, north] = [middle.east + (JOINED_M * (b.north - a.north)) / length, middle.north - (JOINED_M * (b.east - a.east)) / length];
      return this.cells!.get(`${Math.floor(east / CELL_M)} ${Math.floor(north / CELL_M)}`)?.some((other) => other !== building && isInside(other.corners, east, north)) ? [middle] : [];
    });
  }

  /** Places all along the walls of the buildings beside the road. */
  walls(): Flat[] {
    return this.all.flatMap(({ corners, radiusM, road, east, north }) => (Math.hypot(road.east - east, road.north - north) < radiusM + BESIDE_M ? wallsOf(corners) : []));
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
 * Only for buildings far from the road, which mostly stand behind others: a part of them stays, those with some room around them.
 * Lonely farms and churches stay. The same buildings always give the same choice.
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
