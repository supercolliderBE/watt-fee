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

/** Finds out what a road is made of, from the ways of a map. */
export function surfacesAlong(road: Parameters<typeof valuesAlong>[0], ways: readonly { surface: Surface; line: readonly { east: number; north: number }[] }[]): SurfaceList {
  const all = valuesAlong<Surface>(road, ways.map(({ surface, line }) => ({ value: surface, line })), "tarmac");
  return all[0]?.[1] === "tarmac" ? all.slice(1) : all;
}

/**
 * Where something about a road changes, from the ways of a map. For each place it looks at the nearest way that goes in the
 * same direction. With `lessLikelyM`, a way counts as that much further away.
 */
export function valuesAlong<Value>(
  road: readonly { east: number; north: number; heading: number; distanceM: number }[], ways: readonly { value: Value; line: readonly { east: number; north: number }[]; lessLikelyM?: number }[], usual: Value,
): [fromM: number, value: Value][] {
  const finder = new RoadFinder(road, 50);
  const nearest = road.map(() => ({ awayM: BESIDE_M, value: usual }));
  for (const { value, line, lessLikelyM = 0 } of ways) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const [dx, dy] = [b.east - a.east, b.north - a.north];
      const length = Math.hypot(dx, dy);
      if (length < 0.1) continue;
      for (const j of finder.within(Math.min(a.east, b.east) - BESIDE_M, Math.min(a.north, b.north) - BESIDE_M, Math.max(a.east, b.east) + BESIDE_M, Math.max(a.north, b.north) + BESIDE_M)) {
        const { east, north, heading } = road[j]!;
        const along = ((east - a.east) * dx + (north - a.north) * dy) / length;
        const awayM = Math.abs((east - a.east) * dy - (north - a.north) * dx) / length + lessLikelyM;
        if (along < -1 || along > length + 1 || awayM >= nearest[j]!.awayM || Math.abs(Math.cos(heading) * dx + Math.sin(heading) * dy) < ALONG * length) continue;
        nearest[j] = { awayM, value };
      }
    }
  }
  const all: [number, Value][] = [];
  // A short piece is nearly always a crossing, or a mistake.
  for (let i = 0; i < road.length;) {
    let end = i;
    while (end < road.length && nearest[end]!.value === nearest[i]!.value) end++;
    const isLong = (road[end] ?? road.at(-1)!).distanceM - road[i]!.distanceM >= SHORTEST_M;
    if (isLong && all.at(-1)?.[1] !== nearest[i]!.value) all.push([Math.round(road[i]!.distanceM), nearest[i]!.value]);
    i = end;
  }
  return all;
}
