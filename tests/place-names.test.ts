// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import type { Building } from "../src/core/route/building.ts";
import type { NamedPlace } from "../src/core/route/named-place.ts";
import { Road } from "../src/core/route/route.ts";
import { linesOf, signStyleOf } from "../src/render/signs.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { nameOfTop } from "../src/world/place-names.ts";

const location = { latitude: 46.5, longitude: 10.4, middleLatitude: 46.5 };
// To the east: level, and at the end a climb.
const road = new Road([[0, 0, 100], [4000, 0, 100], [7000, 0, 310]], false);
const box = (east: number, north: number): Building => ({ corners: [{ east, north }, { east: east + 10, north }, { east: east + 10, north: north + 10 }, { east, north: north + 10 }], heightM: 8, isChurch: false });
const houses = (fromM: number, toM: number) => Array.from({ length: (toM - fromM) / 25 }, (_, i) => fromM + 25 * i).flatMap((east) => [box(east, 14), box(east, -26)]);
const village = (name: string, east: number, more: Partial<NamedPlace> = {}): NamedPlace => ({ kind: "village", name, east, north: 40, ...more });

const signsOf = (country: string, places: NamedPlace[], buildings: Building[]) => {
  const world = new World(road, 1, new Ground({ heightAt: () => 100 }, location, undefined, { buildings, ways: [], places }), country);
  return world.stretches.flatMap((_, i) => world.stretch(i).roadside.signs);
};
const named = (...args: Parameters<typeof signsOf>) => signsOf(...args).flatMap(({ sign, east }) => (sign.kind === "place" ? [`${sign.isEnd ? "end of " : ""}${sign.name} ${Math.round(east / 100)}`] : []));

test("a village has its name where its houses begin, and in France also where they end", () => {
  const places = [village("Bédoin", 1500), village("Too far", 2500, { north: 900 }), village("A quarter", 1500, { kind: "quarter" })];
  expect(named("France", places, houses(1200, 1900))).toEqual(["Bédoin 11", "end of Bédoin 20"]);
  expect(named("Ireland", places, houses(1200, 1900))).toEqual(["Bédoin 11"]);
});

test("where a ride starts in a village its name stands just after the start, and two villages in one row share the road", () => {
  expect(named("Germany", [village("Two", 1000), village("One", 200)], houses(0, 1500))).toEqual(["One 1", "Two 6", "end of Two 16"]);
});

test("a hamlet on the road has a name, but not one that is only on the map", () => {
  const hamlet = (north: number) => [village("Pecol", 2000, { kind: "hamlet", north })];
  expect(named("Italy", hamlet(30), [])).toEqual(["Pecol 19", "end of Pecol 21"]);
  expect(named("Italy", hamlet(180), [])).toEqual([]);
});

test("the top of a climb has the name of the pass", () => {
  const places: NamedPlace[] = [{ kind: "peak", name: "Mountain", east: 7010, north: 0 }, { kind: "pass", name: "Passo Pordoi", east: 6900, north: 50 }];
  expect(signsOf("Italy", places, []).flatMap(({ sign }) => (sign.kind === "top" ? [sign.name] : []))).toEqual(["Passo Pordoi"]);
  expect(nameOfTop(places.slice(0, 1), { east: 7000, north: 0 })).toBe("Mountain");
  expect(nameOfTop(places, { east: 3000, north: 0 })).toBeUndefined();
});

test("each country has its own signs, with a line for each language", () => {
  expect(linesOf("Canazei - Cianacei")).toEqual(["Canazei", "Cianacei"]);
  expect(linesOf("Donostia / San Sebastián")).toEqual(["Donostia", "San Sebastián"]);
  expect(linesOf("Saint-Jean-de-Luz")).toEqual(["Saint-Jean-de-Luz"]);
  const looks = ["France", "Germany", "Switzerland", "Austria", "Italy", "United States", "Ireland"].map((country) => JSON.stringify(signStyleOf(country).place));
  expect(new Set(looks).size).toBe(looks.length);
  expect(["Ireland", "France"].map((country) => signStyleOf(country).place.hasIrish ?? false)).toEqual([true, false]);
});
