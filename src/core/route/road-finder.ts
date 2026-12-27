// SPDX-License-Identifier: AGPL-3.0-or-later

type Flat = { east: number; north: number };

/** One number for each block. Long routes look up millions of blocks, and making a text for each takes many times longer. */
const keyOf = (column: number, row: number) => column * 2 ** 24 + row;

/** Finds the parts of a road near a place, without looking at all of it. */
export class RoadFinder {
  private blocks = new Map<number, number[]>();
  private places: readonly Flat[];
  private blockM: number;

  constructor(places: readonly Flat[], blockM: number) {
    this.places = places;
    this.blockM = blockM;
    places.forEach(({ east, north }, i) => {
      const key = keyOf(Math.floor(east / blockM), Math.floor(north / blockM));
      const block = this.blocks.get(key);
      if (block) block.push(i);
      else this.blocks.set(key, [i]);
    });
  }

  /** The indexes of the places in all blocks that touch a rectangle, in order. */
  within(west: number, south: number, east: number, north: number): number[] {
    const found: number[] = [];
    const [first, last] = [Math.floor(south / this.blockM), Math.floor(north / this.blockM)];
    for (let c = Math.floor(west / this.blockM); c <= Math.floor(east / this.blockM); c++) {
      for (let r = first; r <= last; r++) for (const i of this.blocks.get(keyOf(c, r)) ?? []) found.push(i);
    }
    return found.sort((a, b) => a - b);
  }

  /** The nearest place, if there is one within `reachM`. */
  nearest(east: number, north: number, reachM: number, isAllowed: (index: number) => boolean = () => true): { index: number; awayM: number } | undefined {
    let [best, squared] = [-1, reachM ** 2];
    const [column, row] = [Math.floor(east / this.blockM), Math.floor(north / this.blockM)];
    // Blocks go round and round, further and further away.
    for (let ring = 0; ring <= Math.ceil(reachM / this.blockM); ring++) {
      if (ring > 0 && squared <= ((ring - 1) * this.blockM) ** 2) break;
      for (let c = -ring; c <= ring; c++) {
        for (let r = -ring; r <= ring; r += Math.abs(c) === ring ? 1 : 2 * ring) {
          for (const i of this.blocks.get(keyOf(column + c, row + r)) ?? []) {
            const place = this.places[i]!;
            const away = (place.east - east) ** 2 + (place.north - north) ** 2;
            if (away < squared && isAllowed(i)) [best, squared] = [i, away];
          }
        }
      }
    }
    return best < 0 ? undefined : { index: best, awayM: Math.sqrt(squared) };
  }

  /** Whether a place is at least this far from the middle of any road. */
  isClear(east: number, north: number, clearM: number): boolean {
    return this.within(east - clearM, north - clearM, east + clearM, north + clearM)
      .every((i) => (this.places[i]!.east - east) ** 2 + (this.places[i]!.north - north) ** 2 >= clearM ** 2);
  }
}
