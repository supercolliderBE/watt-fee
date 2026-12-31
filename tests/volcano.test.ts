// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { Road } from "../src/core/route/route.ts";
import { toDegrees, toMetres } from "../src/core/route/location.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { streamFrom } from "../src/world/volcano.ts";

const location = { latitude: 37.7, longitude: 15, middleLatitude: 37.7 };
// A cone with its top 2 km north of a road that goes round it.
const top = { east: 1500, north: 2500 };
const heightAt = (east: number, north: number) => 2000 - 0.25 * Math.hypot(east - top.east, north - top.north);
const map = { heightAt: (latitude: number, longitude: number) => { const { east, north } = toMetres(location, latitude, longitude); return heightAt(east, north); } };
const crater = toDegrees(location, top.east, top.north);
const road = new Road(Array.from({ length: 300 }, (_, i): [number, number, number] => [i * 10, 0, heightAt(i * 10, 0)]), false);
const make = (withCrater: boolean) => new World(road, 1, new Ground(map, location), "Italy", undefined, withCrater ? [crater.latitude, crater.longitude] : undefined);

test("lava flows down, from the crater and beside the road, but never over the road", () => {
  const { volcano } = make(true).land;
  expect(volcano!.crater.height).toBeCloseTo(2000, 0);
  expect(volcano!.heatAt(top.east, top.north)).toBe(1);
  expect(volcano!.streams.length).toBeGreaterThan(200);
  expect(volcano!.streams.some(({ north }) => north < 150)).toBe(true);
  for (const { east, north } of road.drawn) expect(volcano!.heatAt(east, north)).toBeLessThan(0.45); // from there on, it is lava
});

test("a stream takes the way down, and ends in a hollow or where it may not flow", () => {
  const down = streamFrom({ east: 0, north: 0 }, 0, (east) => -0.1 * east, (east) => east < 300);
  expect(down.length).toBeGreaterThan(20);
  expect(down.at(-1)!.east).toBeLessThan(300);
  expect(down.at(-1)!.east).toBeGreaterThan(280);
  const hollow = streamFrom({ east: 0, north: 0 }, 0, (east) => Math.abs(east - 200), () => true);
  expect(Math.abs(hollow.at(-1)!.east - 200)).toBeLessThan(20);
});

test("nothing grows in lava, and other roads have none", () => {
  expect(make(false).land.volcano).toBeUndefined();
  const world = make(true);
  const { trees, bushes, rocks, roadside } = world.stretch(8);
  expect(trees.length + bushes.length).toBeGreaterThan(20);
  for (const { east, north } of [...trees, ...bushes, ...rocks, ...roadside.treats]) expect(world.land.volcano!.heatAt(east, north)).toBeLessThanOrEqual(0.05);
});
