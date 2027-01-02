// SPDX-License-Identifier: AGPL-3.0-or-later
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { toMetres } from "../src/core/route/location.ts";
import { unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";
import { LANDMARK_KINDS, landmarkShape } from "../src/render/landmarks.ts";
import { BRIDGES, landmarksNear, type LandmarkKind } from "../src/world/landmarks.ts";

const CLEAR_M = 4.5; // from the middle of the road

/** The parts of a model that somebody on a road could hit, seen from above: three corners each. */
const plans = new Map(LANDMARK_KINDS.map((kind) => {
  const { array } = landmarkShape(kind).getAttribute("position");
  expect(array.every(Number.isFinite), kind).toBe(true);
  expect(array.length, kind).toBeGreaterThan(200);
  const parts: number[][] = [];
  for (let i = 0; i < array.length; i += 9) {
    const v = Array.from(array.slice(i, i + 9));
    if (Math.min(v[1]!, v[4]!, v[7]!) < 6) parts.push([v[0]!, v[2]!, v[3]!, v[5]!, v[6]!, v[8]!]);
  }
  return [kind, parts] as const;
}));

/** From a place to a part of a model: 0 on it. */
function away(x: number, z: number, part: number[]): number {
  let [best, left, right] = [Infinity, false, false];
  for (let k = 0; k < 3; k++) {
    const [ax, az, bx, bz] = [part[k * 2]!, part[k * 2 + 1]!, part[(k * 2 + 2) % 6]!, part[(k * 2 + 3) % 6]!];
    const [dx, dz] = [bx - ax, bz - az];
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - along * dx, z - az - along * dz));
    if (dx * (z - az) - dz * (x - ax) > 0) left = true; else right = true;
  }
  return left && right ? best : 0;
}

const files = readdirSync("routes", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".json")).sort();
test("no landmark stands on a road, and every one of them can be seen from a road", () => {
  const seen = new Set<LandmarkKind>();
  const hits: string[] = [];
  for (const file of files) {
    const route = unpackRoute(JSON.parse(readFileSync(`routes/${file}`, "utf8")));
    const segment = route?.segments[0];
    const location = route?.location;
    if (!segment || !location) continue;
    const { drawn } = new Road(segment.points, segment.isLoop);
    const landmarks = landmarksNear((latitude, longitude) => toMetres(location, latitude, longitude), ({ east, north }, reachM) => {
      let [best, bestM] = [drawn[0]!, Infinity];
      for (const place of drawn) {
        const m = Math.hypot(place.east - east, place.north - north);
        if (m < bestM) [best, bestM] = [place, m];
      }
      return bestM < reachM ? best : undefined;
    }, () => 0);
    for (const { kind, east, north, turn } of landmarks) {
      seen.add(kind);
      if (BRIDGES[kind]) continue; // these go over the road, or end beside it
      let [closest, where] = [Infinity, 0];
      for (const place of drawn) {
        const [x, z] = [place.east - east, north - place.north];
        if (Math.hypot(x, z) > 180) continue;
        const [alongX, alongZ] = [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
        for (const part of plans.get(kind)!) {
          const m = away(alongX, alongZ, part);
          if (m < closest) [closest, where] = [m, place.distanceM];
        }
      }
      if (closest < CLEAR_M) hits.push(`${file}: ${kind} is ${closest.toFixed(1)} m from the road at ${Math.round(where)} m`);
    }
  }
  expect(hits).toEqual([]);
  expect(LANDMARK_KINDS.filter((kind) => !seen.has(kind))).toEqual([]);
}, 60_000);
