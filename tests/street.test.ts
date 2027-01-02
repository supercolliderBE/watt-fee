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
  expect(shownIn(make()).every(({ corners }) => corners.every(({ north }) => north > 3.9))).toBe(true);
});

test("there is a pavement up to the houses, and only on their side", () => {
  const { street } = make(4.6);
  const at = road.drawn.findIndex(({ distanceM }) => distanceM >= 120);
  expect(street.pavementTo(at, -1)).toBeCloseTo(4.2);
  expect(street.pavementTo(at, 1)).toBe(0);
  const far = road.drawn.findIndex(({ distanceM }) => distanceM >= 300);
  expect(street.pavementTo(far, -1)).toBe(0);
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
  expect(world.street.lessAt(40)).toBeCloseTo((ROAD_WIDTH_M - 4.6) / 2);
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

test("the map decides how wide each road is, with slow changes", () => {
  const way = (kind: "street" | "path", widthM: number, from: number, to: number, north = 0) => ({ kind, widthM, on: "land" as const, line: [{ east: from, north }, { east: to, north }] });
  const ways = [way("street", 7.5, -60, 200), way("street", 5, 200, 460), way("path", 1.3, -60, 460, 2)];
  const there = new Ground({ heightAt: () => 100 }, { latitude: 50.5, longitude: 5.2, middleLatitude: 50.5 }, undefined, { buildings, ways });
  const { street, widths } = new World(road, 1, there, "Belgium");
  expect(widths.map(([, widthM]) => widthM)).toEqual([7.5, 5]); // the path beside it does not count
  expect(2 * street.halfNear(100)).toBeCloseTo(7.5);
  expect(2 * street.halfNear(330)).toBeCloseTo(5);
  for (let m = 0; m < 400; m += 5) expect(Math.abs(street.halfNear(m + 5) - street.halfNear(m))).toBeLessThan(0.2);
  // A row of six houses is a village, which has a pavement.
  expect(street.pavementTo(street.sampleAt(120), -1)).toBeGreaterThan(street.halfNear(120) + 0.9);
  expect(street.pavementTo(street.sampleAt(300), -1)).toBe(0);
});

test("front gardens beside an old street have walls with gates, and cars stand beside the road", () => {
  const long = new Road(Array.from({ length: 21 }, (_, i) => [i * 20, 0, 100 + i] as [number, number, number]), false);
  // On the left, with a garden of 6 m in front of each house.
  const rows = new Ground({ heightAt: () => 98 }, { latitude: 50.5, longitude: 5.2, middleLatitude: 50.5 }, undefined, { buildings: Array.from({ length: 24 }, (_, i) => house(60 + i * 12, 8.3)), ways: [] });
  const world = (streetM?: number) => new World(long, 1, rows, "Belgium", undefined, undefined, streetM);
  const old = world(4.6);
  const all = old.stretches.map((_, i) => old.stretch(i).roadside);
  const [gardens, cars] = [all.flatMap((one) => one.gardens), all.flatMap((one) => one.cars)];
  expect(gardens.filter(({ kind }) => kind === "gate").length).toBeGreaterThan(5);
  expect(cars.length).toBeGreaterThan(2);
  for (const { from, to, distanceM } of gardens) {
    for (const { north } of [from, to]) expect(north > 4.6 / 2 + 1 && north < 8).toBe(true);
    expect(from.height).toBeGreaterThanOrEqual(long.at(distanceM).height); // the land is lower here
  }
  for (const car of cars) {
    expect(car.north - 0.86).toBeGreaterThan(4.6 / 2); // half its width: it never stands on the road
    for (const lamp of all.flatMap((one) => one.lamps)) expect(Math.hypot(lamp.east - car.east, lamp.north - car.north)).toBeGreaterThan(2.5);
  }
  const usual = world();
  expect(usual.stretches.flatMap((_, i) => usual.stretch(i).roadside.gardens).length).toBe(0);
});
