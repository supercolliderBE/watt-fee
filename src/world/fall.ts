// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Flat } from "./shapes.ts";

/** For each place along a stream: how far the water has come, in metres over the ground, and how steep it is there (1 is 45 degrees). */
export function fallAlong(line: readonly Flat[], heightAt: (east: number, north: number) => number): { alongM: number; steep: number }[] {
  const heights = line.map(({ east, north }) => heightAt(east, north));
  const apart = (a: number, b: number) => Math.hypot(line[a]!.east - line[b]!.east, line[a]!.north - line[b]!.north);
  const isUphill = heights.at(-1)! > heights[0]!; // drawn the wrong way: water never goes up
  let alongM = 0;
  return line.map((_, i) => {
    if (i > 0) alongM += Math.hypot(apart(i, i - 1), heights[i]! - heights[i - 1]!);
    const [before, after] = [Math.max(0, i - 1), Math.min(line.length - 1, i + 1)];
    return { alongM: isUphill ? -alongM : alongM, steep: Math.abs(heights[after]! - heights[before]!) / Math.max(1, apart(after, before)) };
  });
}
