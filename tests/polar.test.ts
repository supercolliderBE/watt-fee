// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { countryAt } from "../src/adapters/places/country.ts";
import { TerrainTiles } from "../src/adapters/terrain/terrain-tiles.ts";
import { picturesOf } from "../src/core/ride/prize.ts";
import { Road } from "../src/core/route/route.ts";
import { animalShape } from "../src/render/animals.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { regionAt } from "../src/world/region.ts";
import { animalOf, treatsOf } from "../src/world/roadside.ts";

const road = new Road(Array.from({ length: 1200 }, (_, i): [number, number, number] => [i * 10, 0, 20]), false);
const covers = { coverAt: () => undefined };
/** Land at 20 m, with the sea from about 200 m to the south of the road. */
const worldAt = (latitude: number, longitude: number) =>
  new World(road, 1, new Ground({ heightAt: (at) => (at < latitude - 0.0018 ? -5 : 20) }, { latitude, longitude, middleLatitude: latitude }, covers), countryAt(latitude, longitude));
const PLACES = { svalbard: worldAt(78.2, 15.8), island: worldAt(-62.2, -58.96), mcmurdo: worldAt(-77.85, 166.7) };
const everything = (world: World) => world.stretches.map((_, i) => world.stretch(i));

test("polar bears live in the Arctic and penguins in Antarctica, and nowhere else", () => {
  const animalAt = (latitude: number, longitude: number) => animalOf(new Ground({ heightAt: () => 20 }, { latitude, longitude, middleLatitude: latitude }));
  expect([animalAt(78.2, 15.8), animalAt(-62.2, -58.96), animalAt(-77.85, 166.7)]).toEqual(["polarbear", "penguin", "penguin"]);
  for (const [latitude, longitude] of [[71.1, 25.7], [62, 7], [46, 8], [20, -156], [-54.8, -68.3]] as const) expect(animalAt(latitude, longitude)).toBeUndefined();
  expect(animalOf(undefined)).toBeUndefined();
  expect(treatsOf(countryAt(78.2, 15.8))).toContain("polarbear");
  expect(treatsOf(countryAt(78.2, 15.8))).not.toContain("penguin");
  expect(treatsOf(countryAt(-77.85, 166.7))).toContain("penguin");
  expect(countryAt(71.1, 25.7)).toBe("Norway");
  expect(regionAt(countryAt(-62.2, -58.96), -62.2, -58.96, "antarctic")).toBe("antarctic");
});

test.each(Object.entries(PLACES))("in %s there are animals beside the road, with a sign that warns for them, and no trees", (_, world) => {
  const stretches = everything(world);
  const animals = stretches.flatMap((stretch) => stretch.animals);
  expect(animals.length).toBeGreaterThan(5);
  for (const { north } of animals) expect(Math.abs(north)).toBeGreaterThan(5.5);
  expect(stretches.flatMap(({ trees, bushes }) => [...trees, ...bushes])).toEqual([]);
  expect(stretches.flatMap(({ roadside }) => roadside.signs).filter(({ sign }) => sign.kind === "animal").length).toBeGreaterThan(1);
  const icebergs = stretches.flatMap((stretch) => stretch.icebergs);
  expect(icebergs.length).toBeGreaterThan(20);
  for (const { north } of icebergs) expect(north).toBeLessThan(-190);
});

test("other roads have no animals and no icebergs", () => {
  for (const { animals, icebergs } of everything(worldAt(50.8, 3.5))) expect([...animals, ...icebergs]).toEqual([]);
});

test("the sea is open around the islands, and frozen near the pole", () => {
  expect(PLACES.island.land.coverAt(500, -400)).toBe("water");
  expect(PLACES.mcmurdo.land.coverAt(500, -400)).toBe("snow");
  expect(PLACES.mcmurdo.land.ground!.heightAt(500, -400)).toBe(0);
  expect(["snow", "bare"]).toContain(PLACES.island.land.coverAt(500, 400));
});

test("nobody has to eat a penguin", () => {
  expect(picturesOf(["penguin", "polarbear"])).toEqual(["🍌"]);
  expect(picturesOf(["penguin", "gelato"])).toEqual(picturesOf(["gelato"]));
});

test("the animals stand on the ground, and look along x", () => {
  for (const animal of ["penguin", "polarbear"] as const) {
    const shape = animalShape(animal);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    expect(Math.abs(min.y)).toBeLessThan(0.08);
    expect(max.y).toBeGreaterThan(0.9);
    expect(max.x).toBeGreaterThan(-min.x * 0.99);
  }
});

test.each([[78.2, 10, 8], [62, 12, 10], [-62.2, 12, 10], [-77.85, 11, 8]])("at latitude %d, the finest heights come from level %d and the coarsest from %d", async (latitude, finest, coarsest) => {
  const levels: number[] = [];
  const near = [{ east: 0, north: 0 }];
  await TerrainTiles.around({ latitude, longitude: 15, middleLatitude: latitude }, near, () => {}, async (url) => {
    levels.push(Number(/terrarium\/(\d+)\//.exec(url)![1]));
    return new Float32Array(256 * 256);
  });
  expect(Math.max(...levels)).toBe(finest);
  expect(Math.min(...levels)).toBe(coarsest);
  expect(levels.length).toBeLessThan(80); // or it takes very long before the ride starts
});

test("cliffs that the map of heights has in the sea are taken away, but a lake keeps its height", () => {
  const location = { latitude: 55, longitude: -6, middleLatitude: 55 };
  const metresNorth = (latitude: number) => (latitude - 55) * 111_195;
  // Land to the south, then a false cliff in the water that slopes down to the open sea. Or a lake with land all around.
  const coast = new Ground({ heightAt: (latitude) => (metresNorth(latitude) < 0 ? 10 : 50 - metresNorth(latitude) / 20) }, location, { coverAt: (latitude) => (metresNorth(latitude) < 0 ? "grass" : "water") });
  expect(coast.heightAt(0, 200)).toBe(0);
  expect(coast.heightAt(0, -200)).toBe(10);
  const lake = new Ground({ heightAt: (latitude) => (metresNorth(latitude) > 2000 ? -5 : 40) }, location, { coverAt: (latitude) => (metresNorth(latitude) > 0 && metresNorth(latitude) < 500 ? "water" : metresNorth(latitude) > 2000 ? "water" : "grass") });
  expect(lake.heightAt(0, 200)).toBe(40);
});
