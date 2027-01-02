// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf } from "../core/route/building.ts";
import type { Flat } from "./shapes.ts";

const MOSTLY_FILLED = 0.7; // of the rectangle around it: then it gets a pitched roof
const PARTLY_FILLED = 0.45; // a small house with a corner like an L gets a smaller rectangle
export const LARGE_M2 = 500; // these are never of natural stone, or with beams

/** A rectangle that a building is drawn as. */
export interface Box extends Flat { long: number; deep: number; /** Along the long side, for x to the east and z to the south. */ x: number; z: number }

/** The rectangle that a house is drawn as. If it is not `isWhole`, the building does not look like one, and its outline is drawn instead. */
export function drawnBox(corners: Flat[]): Box & { isWhole: boolean } {
  const box = boxAround(corners);
  const area = Math.abs(areaOf(corners));
  const filled = area / (box.long * box.deep);
  if (filled > MOSTLY_FILLED) return { ...box, isWhole: true };
  if (filled <= PARTLY_FILLED || area >= LARGE_M2) return { ...box, isWhole: false };
  return { ...box, long: box.long * Math.sqrt(filled), deep: box.deep * Math.sqrt(filled), isWhole: true };
}

/** Its corners, against the clock. With `cut`, each side is this much further in: both ends of the long side, then those of the short one. */
export function cornersOf({ east, north, long, deep, x, z }: Box, cut: readonly number[] = [0, 0, 0, 0]): Flat[] {
  const [low, high, left, right] = [cut[0]! - long / 2, long / 2 - cut[1]!, cut[2]! - deep / 2, deep / 2 - cut[3]!];
  return ([[low, left], [high, left], [high, right], [low, right]] as const).map(([along, beside]) => ({ east: east + along * x + beside * z, north: north - along * z + beside * x }));
}

/** The smallest rectangle around an outline. */
function boxAround(corners: Flat[]): Box {
  let best: Box | undefined;
  const lengths = corners.map((a, i) => Math.hypot(corners[(i + 1) % corners.length]!.east - a.east, corners[(i + 1) % corners.length]!.north - a.north));
  const shortestM = Math.min(1, Math.max(...lengths)); // a round tank only has short sides
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const length = lengths[i]!;
    if (length < shortestM) return;
    const [x, y] = [(b.east - a.east) / length, (b.north - a.north) / length];
    const along = corners.map(({ east, north }) => east * x + north * y);
    const beside = corners.map(({ east, north }) => north * x - east * y);
    const [low, high, left, right] = [Math.min(...along), Math.max(...along), Math.min(...beside), Math.max(...beside)];
    if (best && (high - low) * (right - left) >= best.long * best.deep) return;
    const [u, v] = [(low + high) / 2, (left + right) / 2];
    const isLong = high - low >= right - left;
    best = {
      east: u * x - v * y, north: u * y + v * x, long: Math.max(high - low, right - left), deep: Math.min(high - low, right - left),
      x: isLong ? x : -y, z: isLong ? -y : -x,
    };
  });
  return best!;
}
