// SPDX-License-Identifier: AGPL-3.0-or-later

type Flat = { east: number; north: number };

/** Finds the parts of a road near a place, without looking at all of it. It is asked so often that it makes no lists or objects on the way. */
export class RoadFinder {
  private blocks = new Map<number, number[]>();
  private places: readonly Flat[];
  private blockM: number;
  private firstColumn = Infinity;
  private firstRow = Infinity;
  private rows = 0;
  /** For each block that was asked about, how many rings around it are known to be empty. */
  private emptyRings = new Map<number, number>();

  constructor(places: readonly Flat[], blockM: number) {
    this.places = places;
    this.blockM = blockM;
    let lastRow = -Infinity;
    for (const { east, north } of places) {
      this.firstColumn = Math.min(this.firstColumn, Math.floor(east / blockM));
      this.firstRow = Math.min(this.firstRow, Math.floor(north / blockM));
      lastRow = Math.max(lastRow, Math.floor(north / blockM));
    }
    this.rows = lastRow - this.firstRow + 1;
    places.forEach(({ east, north }, i) => {
      const key = this.keyOf(Math.floor(east / blockM), Math.floor(north / blockM));
      const block = this.blocks.get(key);
      if (block) block.push(i);
      else this.blocks.set(key, [i]);
    });
  }

  /**
   * One number for each block, or -1 if it is outside all places. Long routes look up millions of blocks: making a text
   * for each takes many times longer, and so do numbers that are not small and whole.
   */
  private keyOf(column: number, row: number): number {
    const c = column - this.firstColumn;
    const r = row - this.firstRow;
    return c < 0 || r < 0 || r >= this.rows ? -1 : c * this.rows + r;
  }

  /** The indexes of the places in all blocks that touch a rectangle, in order. */
  within(west: number, south: number, east: number, north: number): number[] {
    const found: number[] = [];
    const [first, last] = [Math.floor(south / this.blockM), Math.floor(north / this.blockM)];
    for (let c = Math.floor(west / this.blockM); c <= Math.floor(east / this.blockM); c++) {
      for (let r = first; r <= last; r++) for (const i of this.blocks.get(this.keyOf(c, r)) ?? []) found.push(i);
    }
    return found.sort((a, b) => a - b);
  }

  /** Whether all places in the blocks that touch a rectangle pass a test. Stops at the first that does not. */
  every(west: number, south: number, east: number, north: number, test: (index: number) => boolean): boolean {
    const first = Math.floor(south / this.blockM);
    const last = Math.floor(north / this.blockM);
    const lastColumn = Math.floor(east / this.blockM);
    for (let c = Math.floor(west / this.blockM); c <= lastColumn; c++) {
      for (let r = first; r <= last; r++) {
        const block = this.blocks.get(this.keyOf(c, r));
        if (block) for (let at = 0; at < block.length; at++) if (!test(block[at]!)) return false;
      }
    }
    return true;
  }

  /** The nearest place, if there is one within `reachM`. */
  nearest(east: number, north: number, reachM: number, isAllowed: (index: number) => boolean = () => true): { index: number; awayM: number } | undefined {
    let best = -1;
    let squared = reachM ** 2;
    const column = Math.floor(east / this.blockM);
    const row = Math.floor(north / this.blockM);
    const here = this.keyOf(column, row);
    const start = here < 0 ? 0 : this.emptyRings.get(here) ?? 0;
    let empty = start;
    // Blocks go round and round, further and further away.
    for (let ring = start; ring <= Math.ceil(reachM / this.blockM); ring++) {
      if (ring > 0 && squared <= ((ring - 1) * this.blockM) ** 2) break;
      let hasAny = false;
      for (let c = -ring; c <= ring; c++) {
        for (let r = -ring; r <= ring; r += Math.abs(c) === ring ? 1 : 2 * ring) {
          const block = this.blocks.get(this.keyOf(column + c, row + r));
          if (!block) continue;
          hasAny = true;
          for (let at = 0; at < block.length; at++) {
            const i = block[at]!;
            const place = this.places[i]!;
            const away = (place.east - east) ** 2 + (place.north - north) ** 2;
            if (away < squared && isAllowed(i)) {
              best = i;
              squared = away;
            }
          }
        }
      }
      if (!hasAny && empty === ring) empty = ring + 1;
    }
    if (here >= 0 && empty > start) this.emptyRings.set(here, empty);
    return best < 0 ? undefined : { index: best, awayM: Math.sqrt(squared) };
  }

  /** Whether a place is at least this far from the middle of any road. */
  isClear(east: number, north: number, clearM: number): boolean {
    return this.every(east - clearM, north - clearM, east + clearM, north + clearM, (i) => (this.places[i]!.east - east) ** 2 + (this.places[i]!.north - north) ** 2 >= clearM ** 2);
  }
}
