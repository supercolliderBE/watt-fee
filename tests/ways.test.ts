// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import type { Way } from "../src/core/route/way.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { alongLand, without, type Flat } from "../src/world/shapes.ts";
import { Spans } from "../src/world/spans.ts";

const area = (shape: Flat[]) => shape.reduce((sum, a, i) => {
  const b = shape[(i + 1) % shape.length]!;
  return sum + (a.east * b.north - b.east * a.north) / 2;
}, 0);
const square = (east: number, north: number, size: number): Flat[] =>
  [{ east, north }, { east: east + size, north }, { east: east + size, north: north + size }, { east, north: north + size }];
const total = (parts: Flat[][]) => parts.reduce((sum, part) => sum + area(part), 0);

test("cutting shapes loses nothing and adds nothing", () => {
  expect(total(without(square(0, 0, 10), square(4, 4, 20)))).toBeCloseTo(100 - 36);
  expect(total(without(square(0, 0, 10), square(3, 3, 2)))).toBeCloseTo(96);
  expect(total(without(square(0, 0, 10), square(20, 20, 2)))).toBeCloseTo(100);
  expect(total(alongLand(square(-13, 7, 31), 10))).toBeCloseTo(961);
});

// A straight and level road to the east, over a bridge and then through a tunnel.
const road = new Road([[0, 0, 100], [1000, 0, 100], [2000, 0, 100]], false);
const line = (...places: [number, number][]) => places.map(([east, north]) => ({ east, north }));
const ways: Way[] = [
  { kind: "street", widthM: 6, on: "land", line: line([0, 2], [400, 2]) },
  { kind: "street", widthM: 6, on: "bridge", line: line([400, 2], [450, 2]) },
  { kind: "street", widthM: 6, on: "tunnel", line: line([1000, -2], [1100, -2]) },
  { kind: "street", widthM: 7, on: "bridge", line: line([700, -50], [700, 50]) }, // crosses, at the same height
  { kind: "water", widthM: 9, on: "land", line: line([425, -200], [425, 200]) },
  { kind: "street", widthM: 4, on: "land", line: line([600, -100], [600, 100]) },
  { kind: "street", widthM: 3, on: "land", line: line([800, 20], [800, 50]) }, // short, and ends nowhere
  { kind: "path", widthM: 1.3, on: "land", line: line([600, 60], [900, 60]) }, // long, and only joined at one end
];
const location = { latitude: 46, longitude: 10, middleLatitude: 46 };
const world = new World(road, 1, new Ground({ heightAt: () => 100 }, location, undefined, { buildings: [], ways }));

test("knows where the road is on a bridge or in a tunnel", () => {
  const spans = new Spans(ways, road).all.map(({ kind, from, to }) => [kind, ...[from, to].map((i) => road.drawn[i]!.distanceM)]);
  expect(spans).toEqual([["tunnel", 1000, 1100], ["bridge", 400, 450]]);
});

test("no bird sings in a tunnel", () => {
  expect([500, 1050, 1500].map((distanceM) => world.soundsAt(distanceM).birds > 0)).toEqual([true, false, true]);
});

test("land goes down below a bridge and over a tunnel, but never over the open road", () => {
  expect(world.land.heightAt(425, 0)).toBeLessThan(96);
  expect(world.land.heightAt(1050, 0)).toBeGreaterThan(108);
  for (const { east, north, height, distanceM } of road.drawn) {
    if (distanceM < 1000 || distanceM > 1100) for (const side of [-3.5, 0, 3.5]) expect(world.land.heightAt(east, north + side)).toBeLessThan(height);
  }
});

test("side roads and rivers stop at our road, except below a bridge, and nothing grows on them", () => {
  const lines = world.stretches.flatMap((_, i) => world.ways!.lines(i, world.land));
  const [streets, rivers] = [lines.filter(({ kind }) => kind === "street"), lines.filter(({ kind }) => kind === "water")];
  const [path] = lines.filter(({ kind, line: places }) => kind === "path" && places.some(({ isEnd }) => isEnd));
  expect(path!.line.at(-1)).toMatchObject({ east: 900, isEnd: true });
  const places = streets.flatMap((street) => street.line);
  expect(places.every(({ east }) => east === 600)).toBe(true); // not our own road, and no bridge in the way
  expect(Math.min(...places.map(({ north }) => Math.abs(north)))).toBeGreaterThan(1.7);
  expect(rivers.some((river) => river.line.some(({ north }) => Math.abs(north) < 2))).toBe(true);
  for (let i = 0; i < world.stretches.length; i++) {
    const { trees, bushes } = world.stretch(i);
    for (const { east, north } of [...trees, ...bushes]) expect(world.ways!.isFree(east, north, 0.3)).toBe(true);
  }
});
