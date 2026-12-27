// SPDX-License-Identifier: AGPL-3.0-or-later

type Flat = { east: number; north: number };

/** Finds the parts of a road near a place, without looking at all of it. */
export class RoadFinder {
  private blocks = new Map<string, number[]>();
  private places: readonly Flat[];
  private blockM: number;

  constructor(places: readonly Flat[], blockM: number) {
    this.places = places;
    this.blockM = blockM;
    places.forEach(({ east, north }, i) => {
      const key = `${Math.floor(east / blockM)} ${Math.floor(north / blockM)}`;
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
      for (let r = first; r <= last; r++) for (const i of this.blocks.get(`${c} ${r}`) ?? []) found.push(i);
    }
    return found.sort((a, b) => a - b);
  }

  /** Whether a place is at least this far from the middle of any road. */
  isClear(east: number, north: number, clearM: number): boolean {
    return this.within(east - clearM, north - clearM, east + clearM, north + clearM)
      .every((i) => (this.places[i]!.east - east) ** 2 + (this.places[i]!.north - north) ** 2 >= clearM ** 2);
  }
}
