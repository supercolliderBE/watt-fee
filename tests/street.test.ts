// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { isRoute, Road } from "../src/core/route/route.ts";
import { ROAD_WIDTH_M, World } from "../src/world/generate.ts";
import { cornersOf, drawnBox } from "../src/world/house-box.ts";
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

test("a house with a corner cut out is not drawn over the road", () => {
  // Clear of the road itself, but the rectangle around it is not: the road bends round its missing corner.
  const bent = new Road([[0, 0, 100], [40, 0, 100], [80, 0, 100], [84, 4, 100], [84, 40, 100], [84, 80, 100], [84, 120, 100]], false);
  const corners = [[62, 4], [76, 4], [80.5, 9], [80.5, 20], [62, 20]].map(([east, north]) => ({ east: east!, north: north! }));
  const there = new Ground({ heightAt: () => 100 }, { latitude: 50.5, longitude: 5.2, middleLatitude: 50.5 }, undefined, { buildings: [{ corners, heightM: 6, isChurch: false }], ways: [] });
  const houses = shownIn(new World(bent, 1, there, "Belgium", undefined, undefined, 4.6)) as unknown as { corners: { east: number; north: number }[] }[];
  expect(houses.length).toBe(1);
  const box = drawnBox(houses[0]!.corners);
  const [a, b, c, d] = cornersOf(box) as [{ east: number; north: number }, { east: number; north: number }, { east: number; north: number }, { east: number; north: number }];
  for (const [from, to] of [[a, b], [b, c], [c, d], [d, a]] as const) for (let k = 0; k <= 20; k++) {
    const [east, north] = [from.east + ((to.east - from.east) * k) / 20, from.north + ((to.north - from.north) * k) / 20];
    for (let m = 0; m < bent.lengthM; m++) expect(Math.hypot(bent.at(m).east - east, bent.at(m).north - north)).toBeGreaterThan(2.5);
  }
});
