// SPDX-License-Identifier: AGPL-3.0-or-later
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";

// In a file of its own, because it is slow: all roads of the game are made.
test("every route has room for a roundabout at both ends", () => {
  for (const file of readdirSync("routes", { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".json"))) {
    const route = unpackRoute(JSON.parse(readFileSync(`routes/${file}`, "utf8")));
    if (!route) continue; // lists of routes
    const { points, isLoop } = route.segments[0]!;
    const { turns, samples } = new Road(points, isLoop);
    for (const { east, north } of turns ?? []) {
      const nearestM = samples.reduce((least, sample) => Math.min(least, Math.hypot(sample.east - east, sample.north - north)), Infinity);
      expect(nearestM, route.name).toBeGreaterThan(20);
    }
  }
}, 60_000);
