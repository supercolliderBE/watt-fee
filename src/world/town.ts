// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf, type Building } from "../core/route/building.ts";
import type { Green } from "../core/route/green.ts";
import type { Flat } from "./shapes.ts";

const CELL_M = 25;
/** All cells within so many cells of one. */
const around = (reach: number) => Array.from({ length: (2 * reach + 1) ** 2 }, (_, i) => [(i % (2 * reach + 1)) - reach, Math.floor(i / (2 * reach + 1)) - reach] as const).filter(([c, r]) => c * c + r * r <= reach ** 2);
const [COUNTED, NEAR] = [around(5), around(6)];
const FLOOR_M = 3;
/** Floors of all buildings together, for each square metre of land. Most villages have less than 0.3, old towns about 0.5, and the middle of Barcelona 3. */
const [TOWN_FROM, CITY_FROM] = [0.5, 0.85];
const GREEN_CELL_M = 10;
const SMALLEST_GREEN_M2 = 400; // smaller ones are flower beds and back gardens
const WIDE = 2 ** 16; // more cells than any route is long

const keyOf = (column: number, row: number) => (column + WIDE / 2) * WIDE + row + WIDE / 2;
const cellOf = (metres: number, cellM: number) => Math.floor(metres / cellM);

/**
 * Where a place is so full of buildings that it is a town, where the ground between them is paved, or even a city, where all of them are shown.
 * It follows from the real buildings, so it is the same for all routes, and no list of towns is needed.
 */
export class Town {
  private floorM2 = new Map<number, number>();
  private floors = new Map<number, number>();
  /** The most floors that are near. */
  private near = new Map<number, number>();
  private greens = new Map<number, Green["kind"]>();

  constructor(buildings: readonly Building[] = [], greens: readonly Green[] = []) {
    for (const { corners, heightM } of buildings) {
      const east = corners.reduce((sum, corner) => sum + corner.east, 0) / corners.length;
      const north = corners.reduce((sum, corner) => sum + corner.north, 0) / corners.length;
      const area = areaOf(corners);
      // A large one covers more cells.
      const across = Math.max(1, Math.ceil(Math.sqrt(area) / CELL_M));
      const stepM = Math.sqrt(area) / across;
      const floors = Math.max(1, Math.round(heightM / FLOOR_M));
      for (let i = 0; i < across; i++) {
        for (let j = 0; j < across; j++) {
          const key = keyOf(cellOf(east + (i - (across - 1) / 2) * stepM, CELL_M), cellOf(north + (j - (across - 1) / 2) * stepM, CELL_M));
          this.floorM2.set(key, (this.floorM2.get(key) ?? 0) + (area / across ** 2) * floors);
        }
      }
    }
    if (this.floorM2.size > 0) for (const green of greens) this.addGreen(green);
  }

  /** Whether a place is in a town, or at its edge: 150 m from where it is full, as beside a beach, a park or a station. */
  has(east: number, north: number): boolean {
    return this.mostNear(east, north) > TOWN_FROM;
  }

  /** The same for a city. */
  isCity(east: number, north: number): boolean {
    return this.mostNear(east, north) > CITY_FROM;
  }

  /** Whether there are many buildings all around a place. */
  isFull(east: number, north: number): boolean {
    return this.floorM2.size > 0 && this.floorsAt(cellOf(east, CELL_M), cellOf(north, CELL_M)) > TOWN_FROM;
  }

  private mostNear(east: number, north: number): number {
    if (this.floorM2.size === 0) return 0;
    const [column, row] = [cellOf(east, CELL_M), cellOf(north, CELL_M)];
    const key = keyOf(column, row);
    let most = this.near.get(key);
    if (most === undefined) {
      most = 0;
      for (const [c, r] of NEAR) most = Math.max(most, this.floorsAt(column + c, row + r));
      this.near.set(key, most);
    }
    return most;
  }

  private floorsAt(column: number, row: number): number {
    const key = keyOf(column, row);
    let floors = this.floors.get(key);
    if (floors === undefined) {
      floors = 0;
      for (const [c, r] of COUNTED) floors += (this.floorM2.get(keyOf(column + c, row + r)) ?? 0) / (COUNTED.length * CELL_M ** 2);
      this.floors.set(key, floors);
    }
    return floors;
  }

  /** The park, lawn or wood that the map has at a place. Only asked in a town. */
  greenAt(east: number, north: number): Green["kind"] | undefined {
    return this.greens.get(keyOf(cellOf(east, GREEN_CELL_M), cellOf(north, GREEN_CELL_M)));
  }

  /** Marks the cells that have their middle in it. */
  private addGreen({ kind, corners }: Green): void {
    if (Math.abs(areaOf(corners)) < SMALLEST_GREEN_M2) return;
    const norths = corners.map(({ north }) => north);
    for (let row = cellOf(Math.min(...norths), GREEN_CELL_M); row <= cellOf(Math.max(...norths), GREEN_CELL_M); row++) {
      const crossings = crossingsOf(corners, (row + 0.5) * GREEN_CELL_M);
      for (let i = 1; i < crossings.length; i += 2) {
        for (let column = Math.ceil(crossings[i - 1]! / GREEN_CELL_M - 0.5); (column + 0.5) * GREEN_CELL_M < crossings[i]!; column++) this.greens.set(keyOf(column, row), kind);
      }
    }
  }
}

/** Where a line from west to east goes in and out of a shape. */
const crossingsOf = (corners: readonly Flat[], north: number): number[] => corners.flatMap((a, i) => {
  const b = corners[(i + 1) % corners.length]!;
  return a.north > north === b.north > north ? [] : [a.east + ((north - a.north) / (b.north - a.north)) * (b.east - a.east)];
}).sort((a, b) => a - b);
