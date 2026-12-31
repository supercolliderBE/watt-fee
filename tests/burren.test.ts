// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { Road } from "../src/core/route/route.ts";
import { isInBurren, limestoneAt } from "../src/world/burren.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

const road = new Road([[0, 0, 100], [3000, 0, 100]], false);
const worldAt = (latitude: number, longitude: number) => new World(road, 1, new Ground({ heightAt: () => 100 }, { latitude, longitude, middleLatitude: latitude }), "Ireland");
const count = (world: World, kind: "trees" | "rocks") => world.stretches.reduce((sum, _, i) => sum + world.stretch(i)[kind].length, 0);

test("only the Burren has bare limestone", () => {
  expect(isInBurren({ latitude: 53.1, longitude: -9.1, middleLatitude: 53.05 })).toBe(true);
  expect(isInBurren({ latitude: 52.2, longitude: -9.1, middleLatitude: 52.2 })).toBe(false);
});

test("its hills are greyer than its fields, and there is none in water", () => {
  const average = (height: number, cover?: "water") => Array.from({ length: 400 }, (_, i) => limestoneAt(i * 37, i * 91, height, cover)).reduce((a, b) => a + b) / 400;
  expect(average(200)).toBeGreaterThan(average(10) + 0.3);
  expect(average(200, "water")).toBe(0);
});

test("it has fewer trees than the rest of Ireland, no conifers, and more stones", () => {
  const [burren, elsewhere] = [worldAt(53.05, -9.1), worldAt(52.2, -9.1)];
  expect(count(burren, "trees")).toBeLessThan(count(elsewhere, "trees") / 2);
  expect(count(burren, "rocks")).toBeGreaterThan(count(elsewhere, "rocks") * 2);
  expect(burren.stretches.flatMap((_, i) => burren.stretch(i).trees).some(({ kind }) => kind === "spruce" || kind === "pine")).toBe(false);
});
