// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import type { Building } from "../src/core/route/building.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import type { Cover } from "../src/core/route/location.ts";

const location = { latitude: 41.4, longitude: 2.16, middleLatitude: 41.4 };
const road = new Road([[0, 0, 0], [1000, 0, 0], [2000, 0, 0]], false);
const square = (east: number, north: number, size: number) => [{ east, north }, { east: east + size, north }, { east: east + size, north: north + size }, { east, north: north + size }];
/** Rows of buildings along the first kilometre, with streets between them. */
const rows = (size: number, apart: number, heightM: number): Building[] => Array.from({ length: Math.floor(1000 / apart) }, (_, i) => i * apart)
  .flatMap((east) => [-3, -2, -1, 0, 1, 2].map((row) => ({ corners: square(east + ((east * 7 + row * 31) % 13) - 6, row < 0 ? row * apart - 10 + apart - size : row * apart + 10, size), heightM, isChurch: false })));
const worldOf = (buildings: Building[], cover: Cover = "buildings") =>
  new World(road, 1, new Ground({ heightAt: () => 100 }, location, { coverAt: () => cover }, { buildings, ways: [], greens: [{ kind: "grass", corners: square(480, 20, 60) }] }), "Spain");
const shownIn = (world: World) => world.stretches.flatMap((_, i) => world.stretch(i).roadside.buildings).length;

const city = worldOf(rows(35, 45, 20));
const village = worldOf(rows(11, 30, 6));

test("towns and villages show all their buildings near the road", () => {
  expect(shownIn(city) / rows(35, 45, 20).length).toBeGreaterThan(0.95);
  expect(shownIn(village) / rows(11, 30, 6).length).toBeGreaterThan(0.95);
});

test("the ground of a city is paved, except in its parks", () => {
  expect(city.land.coverAt(300, 8)).toBe("paved");
  expect(city.land.coverAt(510, 50)).toBe("grass");
  expect(city.land.coverAt(1800, 8)).toBe("grass"); // far outside it
  expect(village.land.coverAt(300, 8)).toBe("grass");
});

test("a city has trees in rows, and no fences, high grass or posts", () => {
  const made = city.stretches.map((_, i) => city.stretch(i)).filter(({ from, to }) => road.drawn[from]!.distanceM > 100 && road.drawn[Math.min(to, road.drawn.length - 1)]!.distanceM < 450);
  expect(made.length).toBeGreaterThan(1);
  const trees = made.flatMap((stretch) => stretch.trees).filter(({ north }) => Math.abs(north) < 120);
  expect(trees.length).toBeGreaterThan(0);
  for (const { north } of trees) expect(Math.abs(north)).toBeCloseTo(5.5, 1);
  expect(made.flatMap(({ roadside }) => roadside.fences)).toHaveLength(0);
  expect(made.flatMap(({ grass }) => [...grass])).toHaveLength(0);
});

test("the same city is made again", () => {
  expect(worldOf(rows(35, 45, 20)).stretch(4).trees).toEqual(city.stretch(4).trees);
});
