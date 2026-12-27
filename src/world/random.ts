// SPDX-License-Identifier: AGPL-3.0-or-later

/** Smooth variation between -1 and 1. */
export function noise(seed: number, x: number, y: number): number {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - column), ease(y - row)];
  const value = (c: number, r: number) => {
    let h = Math.imul(column + c, 374761393) ^ Math.imul(row + r, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return (((h ^ (h >>> 16)) >>> 0) / 0xffffffff) * 2 - 1;
  };
  const south = value(0, 0) * (1 - u) + value(1, 0) * u;
  const north = value(0, 1) * (1 - u) + value(1, 1) * u;
  return south * (1 - v) + north * v;
}

/** Repeatable "random" numbers from 0 to 1. */
export function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
