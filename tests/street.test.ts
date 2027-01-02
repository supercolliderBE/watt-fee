// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { isRoute, Road } from "../src/core/route/route.ts";
import { ROAD_WIDTH_M, World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

const huy = unpackRoute(JSON.parse(readFileSync(new URL("../routes/huy.json", import.meta.url), "utf8")))!;
const road = new Road(Array.from({ length: 11 }, (_, i) => [i * 40, 0, 100] as [number, number, number]), false);
/** A house of 8 by 8 m, with its front at `north`. */
const house = (east: number, north: number) => {
  const far = north + Math.sign(north) * 8;
  const [low, high] = [Math.min(north, far), Math.max(north, far)];
  return { corners: [{ east, north: low }, { east: east + 8, north: low }, { east: east + 8, north: high }, { east, north: high }], heightM: 6, isChurch: false };
};
const buildings = [0, 1, 2, 3, 4, 5].map((i) => house(100 + i * 8, 4)); // in a row, on the left
const ground = new Ground({ heightAt: () => 100 }, { latitude: 50.5, longitude: 5.2, middleLatitude: 50.5 }, undefined, { buildings, ways: [] });
const make = (streetM?: number) => new World(road, 1, ground, "Belgium", undefined, undefined, streetM);
const shownIn = (world: World) => world.stretches.flatMap((_, i) => (world as unknown as { village: { buildings(i: number): { corners: { north: number }[] }[] } }).village.buildings(i));

test("the Mur de Huy is as narrow as the real street, also after packing", () => {
  expect(huy.segments[0]!.streetM).toBe(4.6);
  expect(unpackRoute(packRoute(huy))!.segments[0]!.streetM).toBe(4.6);
  expect(isRoute({ ...huy, segments: [{ ...huy.segments[0]!, streetM: 0.5 }] })).toBe(false);
});

test("houses stand right beside a narrow street, and none is left out", () => {
  const houses = shownIn(make(4.6));
  expect(houses.length).toBe(6);
  for (const { corners } of houses) expect(Math.min(...corners.map(({ north }) => north))).toBeCloseTo(4);
  expect(shownIn(make()).every(({ corners }) => corners.every(({ north }) => north > 6))).toBe(true);
});

test("there is a pavement up to the houses, and only on their side", () => {
  const { street } = make(4.6);
  const at = road.drawn.findIndex(({ distanceM }) => distanceM >= 120);
  expect(street!.pavementTo(at, -1)).toBeCloseTo(4.2);
  expect(street!.pavementTo(at, 1)).toBe(0);
  const far = road.drawn.findIndex(({ distanceM }) => distanceM >= 300);
  expect(street!.pavementTo(far, -1)).toBe(0);
  expect(make().street).toBeUndefined();
});

test("nothing stands or grows on the street or its pavement", () => {
  const world = make(4.6);
  for (let i = 0; i < world.stretches.length; i++) {
    const { grass, trees, bushes, roadside } = world.stretch(i);
    expect([roadside.fences.length, roadside.posts.length]).toEqual([0, 0]);
    const places = [...trees, ...bushes, ...roadside.lamps, ...Array.from({ length: grass.length / 5 }, (_, k) => ({ east: grass[k * 5]!, north: grass[k * 5 + 1]! }))];
    for (const { east, north } of places) {
      if (east < 0 || east > 400) continue;
      expect(Math.abs(north)).toBeGreaterThan(4.6 / 2);
      if (east > 105 && east < 140 && !roadside.lamps.some((lamp) => lamp.east === east)) expect(north > 0 && north < 4).toBe(false);
    }
  }
  expect(world.street!.lessM).toBeCloseTo((ROAD_WIDTH_M - 4.6) / 2);
});
