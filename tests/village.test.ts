// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { streetMapAround } from "../src/adapters/terrain/street-map.ts";
import { readShapes } from "../src/adapters/terrain/vector-tile.ts";
import { areaOf, type Building } from "../src/core/route/building.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { Village } from "../src/world/village.ts";

const location = { latitude: 46.5, longitude: 10.4, middleLatitude: 46.5 };

// Writes a small piece of a map, the opposite of vector-tile.ts.
const number = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...number(Math.floor(value / 128))]);
const field = (id: number, content: number[]) => [...number(id * 8 + 2), ...number(content.length), ...content];
const text = (value: string) => [...new TextEncoder().encode(value)];
const signed = (value: number) => number(value < 0 ? -value * 2 - 1 : value * 2);
/** Outlines, in 4096 parts of the square. */
function outlines(...rings: [number, number][][]): number[] {
  let [x, y] = [0, 0];
  return rings.flatMap((ring) => {
    const steps = ring.map(([a, b]) => {
      const step = [...signed(a - x), ...signed(b - y)];
      [x, y] = [a, b];
      return step;
    });
    return [...number(9), ...steps[0]!, ...number((ring.length - 1) * 8 + 2), ...steps.slice(1).flat(), 15];
  });
}
const layer = (name: string, tags: [string, string | number][], shape: number[], type: number) => field(3, [
  ...field(1, text(name)),
  ...field(2, [...field(2, tags.flatMap((_, i) => [i, i])), 24, type, ...field(4, shape)]),
  ...tags.flatMap(([key]) => field(3, text(key))),
  ...tags.flatMap(([, value]) => field(4, typeof value === "string" ? field(1, text(value)) : [40, ...number(value)])),
  ...[40, ...number(4096)],
]);
const square = (x: number, y: number, size: number): [number, number][] => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
const piece = Uint8Array.from([
  ...layer("building", [["render_height", 12]], outlines(square(1000, 1000, 40), square(1010, 1010, 10).reverse(), square(4090, 2000, 40)), 3),
  ...layer("place", [["class", "village"], ["name", "船津"], ["name:latin", "Funatsu"]], [...number(9), ...signed(2048), ...signed(2048)], 1),
  ...layer("mountain_peak", [["class", "saddle"], ["name", "Passo Alto"]], [...number(9), ...signed(100), ...signed(100)], 1),
  ...layer("poi", [["class", "place_of_worship"], ["subclass", "christian"]], [...number(9), ...signed(1020), ...signed(1020)], 1),
  ...layer("water", [], outlines(square(0, 0, 4096)), 3),
]);

test("reads shapes and their tags, of the wanted layers only", () => {
  const shapes = readShapes(piece, ["building", "poi"]);
  expect([...shapes.keys()]).toEqual(["building", "poi"]);
  const [building] = shapes.get("building")!;
  expect(building!.tags).toEqual({ render_height: 12 });
  expect(building!.parts).toHaveLength(3);
  expect(building!.parts[0]![2]).toEqual({ x: 1040 / 4096, y: 1040 / 4096 });
  expect(() => readShapes(piece.subarray(0, 1), ["building"])).toThrow();
});

test("a building is found once, without its courtyard, and a church is known", async () => {
  const [x, y] = [8665, 5795]; // the square of the location
  const load = async (_: number, a: number, b: number) => (a === x && b === y ? piece : undefined);
  const { buildings, places } = await streetMapAround(location, [{ east: 0, north: 0 }], () => {}, load);
  expect(places).toMatchObject([{ kind: "village", name: "船津", latin: "Funatsu" }, { kind: "pass", name: "Passo Alto" }]);
  expect(buildings).toHaveLength(1); // the third one belongs to the next square
  expect(buildings[0]).toMatchObject({ heightM: 12, isChurch: true });
  // 40 of 4096 parts of a square of about 1680 m
  expect(areaOf(buildings[0]!.corners)).toBeGreaterThan(200);
  expect(areaOf(buildings[0]!.corners)).toBeLessThan(330);
});

const road = new Road([[0, 0, 0], [500, 0, 0], [1000, 0, 0]], false);
const box = (east: number, north: number, size: number): Building => ({
  corners: [{ east, north }, { east: east + size, north }, { east: east + size, north: north + size }, { east, north: north + size }], heightM: 8, isChurch: false,
});

test("buildings never stand on the road", () => {
  // Beside the road, a little on it, across it, and too far away.
  const village = new Village([box(200, 20, 10), box(400, 3, 10), box(600, -10, 20), box(800, 900, 10)], road, 40);
  const placed = Array.from({ length: 100 }, (_, i) => village.buildings(i)).flat();
  expect(placed).toHaveLength(2);
  expect(placed[0]!.corners[0]).toEqual({ east: 200, north: 20 });
  for (const { corners } of placed) for (const { north } of corners) expect(north).toBeGreaterThan(6.2);
  expect(village.isFree(205, 25, 1)).toBe(false);
  expect(village.isFree(198, 25, 1)).toBe(true);
  expect(village.isFree(199, 25, 1)).toBe(false);
});

test("street lamps stand only between houses, with their arm over the road", () => {
  const houses = Array.from({ length: 11 }, (_, i) => 200 + 25 * i).flatMap((east) => [box(east, 14, 10), box(east, -26, 10)]);
  const world = new World(road, 1, new Ground({ heightAt: () => 100 }, location, undefined, { buildings: [...houses, box(850, 20, 10)], ways: [] }));
  const lamps = world.stretches.flatMap((_, i) => world.stretch(i).roadside.lamps);
  expect(lamps.length).toBeGreaterThan(3);
  expect(lamps.length).toBeLessThan(14);
  for (const { east, north, turn } of lamps) {
    expect(east).toBeGreaterThan(120);
    expect(east).toBeLessThan(550); // none at the lonely farm
    expect(Math.abs(north)).toBeCloseTo(5.4, 0);
    expect(Math.sin(turn)).toBeCloseTo(-Math.sign(north), 1);
  }
  expect(new Set(lamps.map(({ north }) => Math.sign(north))).size).toBe(2);
});

test("no building stands in a landmark, and nothing else has room there", () => {
  const landmark = { kind: "obelisk" as const, east: 200, north: 25, height: 0, turn: 0, clearM: 20 };
  const near = new Village([box(200, 20, 10), box(400, 20, 10)], road, 40, [], undefined, undefined, [landmark]);
  expect(near.isFree(400, 24, 1)).toBe(false);
  expect(near.isFree(200, 30, 1)).toBe(false);
  expect(near.isFree(200, 60, 1)).toBe(true);
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap((stretch) => near.buildings(stretch)).every(({ east }) => east > 300)).toBe(true);
});
