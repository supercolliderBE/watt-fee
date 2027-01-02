// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf } from "../core/route/building.ts";
import type { Green } from "../core/route/green.ts";
import type { RoadFinder } from "../core/route/road-finder.ts";
import type { Flat } from "./shapes.ts";

/** A real sports field near the road: a rectangle around its middle. */
export interface Pitch extends Flat {
  /** The map does not tell which sport, but its size does. */
  kind: "football" | "tennis" | "court";
  /** Direction of its long side, in radians from the east. */
  heading: number;
  longM: number;
  wideM: number;
}

const SIZES: Record<Pitch["kind"], { long: [number, number]; wide: [number, number] }> = {
  football: { long: [80, 130], wide: [45, 90] }, tennis: { long: [30, 42], wide: [14, 21] }, court: { long: [18, 50], wide: [9, 32] },
};
const FULL = 0.85; // of its rectangle; others have another shape, and stay a lawn
const SEEN_M = 400;
const FROM_ROAD_M = 6;

/** All sports fields that can be seen from the road, by stretch. `stretchOf` is for a sample of the road. */
export function pitchesNear(greens: readonly Green[], road: RoadFinder, stretchOf: (sample: number) => number): Map<number, Pitch[]> {
  const found = new Map<number, Pitch[]>();
  for (const { kind, corners } of greens) {
    const pitch = kind === "pitch" && pitchOf(corners);
    if (!pitch) continue;
    const near = road.nearest(pitch.east, pitch.north, SEEN_M);
    if (!near || !isBeside(pitch, road)) continue;
    const stretch = stretchOf(near.index);
    found.set(stretch, [...(found.get(stretch) ?? []), pitch]);
  }
  return found;
}

/** The smallest rectangle around a shape lies along one of its sides. */
function pitchOf(corners: readonly Flat[]): Pitch | undefined {
  let best: { area: number; heading: number; longM: number; wideM: number; east: number; north: number } | undefined;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    if (Math.hypot(b.east - a.east, b.north - a.north) < 1) return;
    const heading = Math.atan2(b.north - a.north, b.east - a.east);
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const [along, across] = [corners.map((c) => c.east * cos + c.north * sin), corners.map((c) => c.north * cos - c.east * sin)];
    const [x0, x1, y0, y1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
    const area = (x1 - x0) * (y1 - y0);
    if (best && best.area <= area) return;
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const isLong = x1 - x0 >= y1 - y0;
    best = { area, heading: isLong ? heading : heading + Math.PI / 2, longM: Math.max(x1 - x0, y1 - y0), wideM: Math.min(x1 - x0, y1 - y0), east: x * cos - y * sin, north: x * sin + y * cos };
  });
  if (!best || Math.abs(areaOf([...corners])) < FULL * best.area) return undefined;
  const { heading, longM, wideM, east, north } = best;
  const kind = (["football", "tennis", "court"] as const).find((one) => {
    const { long, wide } = SIZES[one];
    return longM >= long[0] && longM <= long[1] && wideM >= wide[0] && wideM <= wide[1];
  });
  return kind && { kind, heading, longM, wideM, east, north };
}

/** A place on a pitch, from its middle. */
export function onPitch({ east, north, heading }: Pitch, alongM: number, leftM: number): Flat {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
  return { east: east + alongM * cos - leftM * sin, north: north + alongM * sin + leftM * cos };
}

function isBeside(pitch: Pitch, road: RoadFinder): boolean {
  const parts = [-1, -0.5, 0, 0.5, 1];
  return parts.every((x) => parts.every((y) => {
    const { east, north } = onPitch(pitch, (x * pitch.longM) / 2, (y * pitch.wideM) / 2);
    return road.isClear(east, north, FROM_ROAD_M);
  }));
}
