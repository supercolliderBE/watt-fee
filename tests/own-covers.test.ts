// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { CoverTiles, ownCover } from "../src/adapters/terrain/cover-tiles.ts";
import { unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";

const root = join(import.meta.dirname, "..");

test("the map of woods and water of every route in the game comes with the game", async () => {
  const missing = new Set<string>();
  let routes = 0;
  for (const name of readdirSync(join(root, "routes"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".json"))) {
    const route = unpackRoute(JSON.parse(readFileSync(join(root, "routes", name), "utf8")));
    if (!route?.location) continue;
    routes++;
    await CoverTiles.around(route.location, new Road(route.segments[0]!.points, route.segments[0]!.isLoop).drawn, undefined, async (url) => {
      if (!existsSync(join(root, "public", ownCover(url)))) missing.add(name);
      return undefined;
    });
  }
  expect(routes).toBeGreaterThan(100);
  expect([...missing], "run node tools/get-maps.ts").toEqual([]);
}, 60_000);
