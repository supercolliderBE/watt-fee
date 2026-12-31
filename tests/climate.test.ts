// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { FAMOUS_ROADS } from "../tools/famous-roads.ts";
import { Road } from "../src/core/route/route.ts";
import { climateAt, treeAt, treesOf, type Climate } from "../src/world/climate.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

test("famous roads have the climate of their place", () => {
  const at = Object.fromEntries(Object.values(FAMOUS_ROADS).flat().map(({ id, from }) => [id, climateAt(...from)]));
  const expected: Record<Climate, string[]> = {
    tropical: ["florida-keys", "haleakala", "kilauea", "letras", "patios"], mediterranean: ["etna", "vesuvius", "sa-calobra", "teide", "ventoux", "chapmans-peak", "sierra-nevada"],
    dry: ["mount-lemmon", "pikes-peak"], temperate: ["stelvio", "muur", "tourmalet", "angliru", "vrsic", "bonette", "fuji", "box-hill", "mount-washington", "kunanyi"],
    northern: ["trollstigen", "lysebotn", "sognefjellet"], arctic: ["adventdalen", "north-cape"], antarctic: ["mcmurdo", "king-george-island"],
  };
  for (const [climate, ids] of Object.entries(expected)) for (const id of ids) expect(at[id], id).toBe(climate);
});

test("other trees grow higher up", () => {
  const kinds = (climate: Parameters<typeof treeAt>[0], high: number) => new Set(Array.from({ length: 100 }, (_, i) => treeAt(climate, high, i / 100)));
  expect(kinds("tropical", 0.05)).toContain("palm");
  expect(kinds("tropical", 0.8)).not.toContain("palm");
  expect(kinds("dry", 0.2)).toContain("cactus");
  expect(kinds("dry", 0.9)).toEqual(new Set(["pine", "spruce"]));
  expect(kinds("mediterranean", -0.1)).toContain("olive"); // below the sea, too
});

test.each([["tropical", 20, -156], ["mediterranean", 40, 3], ["dry", 32, -110], ["temperate", 50, 4], ["northern", 62, 7]] as const)("beside a %s road, only trees of that climate grow", (climate, latitude, longitude) => {
  const road = new Road(Array.from({ length: 100 }, (_, i): [number, number, number] => [i * 10, 0, 100]), false);
  const world = new World(road, 1, new Ground({ heightAt: () => 100 }, { latitude, longitude, middleLatitude: latitude }));
  expect(world.land.ground!.climate).toBe(climate);
  const trees = [1, 2, 3, 4].flatMap((i) => world.stretch(i).trees);
  expect(trees.length).toBeGreaterThan(50);
  for (const { kind } of trees) expect(treesOf(climate)).toContain(kind);
});
