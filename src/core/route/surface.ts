// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "./road-finder.ts";

/** What a road is made of. */
export type Surface = "tarmac" | "gravel" | "cobbles";
/** Where each surface starts, in metres from the start of the road. Before the first, and if there are none, it is tarmac. */
export type SurfaceList = [fromM: number, surface: Surface][];

const SURFACES: readonly unknown[] = ["tarmac", "gravel", "cobbles"];
const BESIDE_M = 8; // a ride and a map are never at exactly the same place
const ALONG = 0.87; // less than 30 degrees apart
const SHORTEST_M = 30;

/** How much a road slows a road bike down (Crr). */
export const ROLLING_RESISTANCE: Record<Surface, number> = { tarmac: 0.004, cobbles: 0.0065, gravel: 0.008 };

export const isSurfaceList = (value: unknown): value is SurfaceList => Array.isArray(value)
  && value.every((part, i) => Array.isArray(part) && part.length === 2 && Number.isFinite(part[0]) && SURFACES.includes(part[1]) && (i === 0 || part[0] > value[i - 1][0]));

export function surfaceAt(surfaces: SurfaceList, distanceM: number): Surface {
  let found: Surface = "tarmac";
  for (const [fromM, surface] of surfaces) {
    if (fromM > distanceM) break;
    found = surface;
  }
  return found;
}

/** How much of a road is made of this, from 0 to 1. */
export function shareOf(surfaces: SurfaceList, surface: Surface, lengthM: number): number {
  let metres = 0;
  surfaces.forEach(([fromM, kind], i) => {
    if (kind === surface) metres += Math.min(lengthM, surfaces[i + 1]?.[0] ?? lengthM) - fromM;
  });
  return metres / lengthM;
}

/** Finds out what a road is made of, from the ways of a map. For each place it looks at the nearest way that goes in the same direction. */
export function surfacesAlong(
  road: readonly { east: number; north: number; heading: number; distanceM: number }[], ways: readonly { surface: Surface; line: readonly { east: number; north: number }[] }[],
): SurfaceList {
  const finder = new RoadFinder(road, 50);
  const nearest = road.map(() => ({ awayM: BESIDE_M, surface: "tarmac" as Surface }));
  for (const { surface, line } of ways) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const [dx, dy] = [b.east - a.east, b.north - a.north];
      const length = Math.hypot(dx, dy);
      if (length < 0.1) continue;
      for (const j of finder.within(Math.min(a.east, b.east) - BESIDE_M, Math.min(a.north, b.north) - BESIDE_M, Math.max(a.east, b.east) + BESIDE_M, Math.max(a.north, b.north) + BESIDE_M)) {
        const { east, north, heading } = road[j]!;
        const along = ((east - a.east) * dx + (north - a.north) * dy) / length;
        const awayM = Math.abs((east - a.east) * dy - (north - a.north) * dx) / length;
        if (along < -1 || along > length + 1 || awayM >= nearest[j]!.awayM || Math.abs(Math.cos(heading) * dx + Math.sin(heading) * dy) < ALONG * length) continue;
        nearest[j] = { awayM, surface };
      }
    }
  }
  const all: SurfaceList = [];
  const add = (fromM: number, surface: Surface) => {
    if ((all.at(-1)?.[1] ?? "tarmac") !== surface) all.push([fromM, surface]);
  };
  // A short piece is nearly always a crossing, or a mistake.
  for (let i = 0; i < road.length;) {
    let end = i;
    while (end < road.length && nearest[end]!.surface === nearest[i]!.surface) end++;
    if ((road[end] ?? road.at(-1)!).distanceM - road[i]!.distanceM >= SHORTEST_M) add(Math.round(road[i]!.distanceM), nearest[i]!.surface);
    i = end;
  }
  return all;
}
