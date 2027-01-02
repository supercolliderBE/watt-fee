// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "../core/route/route.ts";
import { randomNumbers } from "./random.ts";
import type { Flat } from "./shapes.ts";
import { STREET_PAVEMENT_M, type Street } from "./street.ts";
import type { Village } from "./village.ts";
import type { Ways } from "./ways.ts";

const STEP_M = 1.5;
const WALL_AWAY_M = STREET_PAVEMENT_M + 0.25; // from the edge of the road, as are the next three
const BAY_AWAY_M = 2.55; // the wall behind a parked car
const CAR_AWAY_M = 1.2; // the middle of a car
const HOUSE = { awayM: 11, nearM: 17 }; // a garden has a house behind it
const [FIRST_M, LAST_M] = [32, 14]; // from the start and the finish, where the arches stand
const SHORTEST = 4; // pieces
const CYCLE = 14; // pieces: in each, a gate and perhaps a parked car
const GATE_AT = 3;
const BAY = { from: 7, to: 11 };
const CAR_CHANCE = 0.6;
const CAR_CLEAR_M = 3;

/** Without its height, which is that of the land or the street. `look` is from 0 to 1, and the same all along a garden. */
export interface GardenPiece<Place = Flat> { kind: "wall" | "gate"; from: Place; to: Place; look: number; /** Along the road. */ distanceM: number; toM: number }
export interface ParkedCar extends Flat { distanceM: number; turn: number; climbs: number; look: number }

/** Walls around the front gardens beside an old street, with gates, and cars that are parked in front of them. */
export class Gardens {
  private found: GardenPiece[] = [];
  readonly cars: ParkedCar[] = [];
  /** Where the pavement ends: at the walls, and behind the cars. */
  readonly edges: Flat[] = [];
  readonly bays: Flat[] = [];

  constructor(road: Road, seed: number, street: Street, village: Village, ways: Ways | undefined) {
    const random = randomNumbers(seed * 8123 + 77);
    const count = Math.floor((road.lengthM - LAST_M) / STEP_M);
    for (const side of [-1, 1]) {
      const beside = (node: number, awayM: number): Flat => {
        const { east, north, heading } = road.at(node * STEP_M);
        const rightM = side * (street.halfNear(node * STEP_M) + awayM);
        return { east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM };
      };
      const isFree = (node: number, awayM: number) => {
        const { east, north } = beside(node, awayM);
        return village.isFree(east, north, 0.3) && (ways?.isFree(east, north, 0.8) ?? true);
      };
      const isGarden = (node: number) => isFree(node, WALL_AWAY_M) && village.hasMany(1, beside(node, HOUSE.awayM), HOUSE.nearM);
      for (let first = Math.ceil(FIRST_M / STEP_M); first < count; first++) {
        if (!isGarden(first)) continue;
        let last = first;
        while (last < count && isGarden(last + 1)) last++;
        if (last - first >= SHORTEST) this.build(road, first, last, side, beside, isFree, random);
        first = last;
      }
    }
  }

  /** One row of gardens, from node to node. */
  private build(road: Road, first: number, last: number, side: number, beside: (node: number, awayM: number) => Flat, isFree: (node: number, awayM: number) => boolean, random: () => number): void {
    for (let start = first; start < last; start += CYCLE) {
      const look = random();
      const nodes = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => start + from + i);
      const hasCar = random() < CAR_CHANCE && start + BAY.to < last && nodes(BAY.from, BAY.to).every((node) => isFree(node, BAY_AWAY_M));
      const add = (node: number, kind: GardenPiece["kind"], from: Flat, to: Flat, toNode = node) => this.found.push({ distanceM: node * STEP_M, toM: toNode * STEP_M, kind, from, to, look });
      for (let node = start; node < Math.min(last, start + CYCLE); node++) {
        const at = node - start;
        const isBay = hasCar && at >= BAY.from && at < BAY.to;
        const awayM = isBay ? BAY_AWAY_M : WALL_AWAY_M;
        if (isBay && at === BAY.from) add(node, "wall", beside(node, WALL_AWAY_M), beside(node, BAY_AWAY_M));
        add(node, at === GATE_AT ? "gate" : "wall", beside(node, awayM), beside(node + 1, awayM), node + 1);
        if (isBay && at === BAY.to - 1) add(node, "wall", beside(node + 1, BAY_AWAY_M), beside(node + 1, WALL_AWAY_M));
        (isBay ? this.bays : this.edges).push(beside(node, awayM));
      }
      if (!hasCar) continue;
      const distanceM = (start + (BAY.from + BAY.to) / 2) * STEP_M;
      const { heading, gradientPercent } = road.at(distanceM);
      const isAhead = side === road.side; // as the traffic on that side
      this.cars.push({ ...beside(distanceM / STEP_M, CAR_AWAY_M), distanceM, turn: heading + (isAhead ? 0 : Math.PI), climbs: (gradientPercent / 100) * (isAhead ? 1 : -1), look: random() });
    }
  }

  /** What belongs to a part of the road. */
  between(fromM: number, toM: number): { pieces: GardenPiece[]; cars: ParkedCar[] } {
    const isHere = ({ distanceM }: { distanceM: number }) => distanceM >= fromM && distanceM < toM;
    return { pieces: this.found.filter(isHere), cars: this.cars.filter(isHere) };
  }

  /** Whether no car stands here. */
  isFree({ east, north }: Flat): boolean {
    return this.cars.every((car) => Math.hypot(car.east - east, car.north - north) > CAR_CLEAR_M);
  }
}
