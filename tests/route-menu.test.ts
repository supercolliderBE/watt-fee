// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { countryAt, flagAt } from "../src/adapters/places/country.ts";
import { COLLECTIONS, loadStage } from "../src/app/collections.ts";
import { DEFAULT_ROUTE_ID, FAMOUS_ROUTES, loadFamous } from "../src/app/famous-routes.ts";
import { FIRST_ROUTE } from "./first-route.ts";
import { toDegrees } from "../src/core/route/location.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { groupRoutes } from "../src/ui/route-menu.ts";
import { FAMOUS_ROADS } from "../tools/famous-roads.ts";

test("knows countries, also close to a border", () => {
  expect(countryAt(46.5286, 10.453)).toBe("Italy"); // the Stelvio pass, 2 km from Switzerland
  expect(flagAt(46.5286, 10.453)).toBe("🇮🇹");
  expect(countryAt(46.6, 10.42)).toBe("Switzerland");
  expect(countryAt(55.95, -3.2)).toBe("United Kingdom");
});

test("groups routes by name of country, with unknown ones last", () => {
  const places: Record<string, string> = { "Ride 10": "Italy", "Ride 2": "Italy", Old: "Country unknown", Coast: "Belgium" };
  const routes = Object.keys(places).map((name) => ({ ...FIRST_ROUTE, name }));
  const groups = groupRoutes(routes, ({ name }) => places[name]!);
  expect(groups.map(([name, inside]) => [name, inside.map((route) => route.name)])).toEqual([
    ["Belgium", ["Coast"]], ["Italy", ["Ride 2", "Ride 10"]], ["Country unknown", ["Old"]],
  ]);
});

const ROADS = Object.entries(FAMOUS_ROADS).flatMap(([country, roads]) => roads.flatMap(({ km, highestM, ...road }) => (km && highestM ? [{ ...road, km, highestM, country }] : [])));

test("at least five famous routes are planned for every country, and the menu knows all that are made", () => {
  for (const [country, roads] of Object.entries(FAMOUS_ROADS)) expect(roads.length, country).toBeGreaterThanOrEqual(country === "Antarctica" || country === "Svalbard" ? 2 : 5);
  expect(FAMOUS_ROUTES.map(({ id, name, country }) => [id, name, country])).toEqual(ROADS.map(({ id, name, country }) => [`famous-${id}`, name, country]));
  expect(new Set(FAMOUS_ROUTES.map(({ id }) => id)).size).toBe(FAMOUS_ROUTES.length);
  expect(FAMOUS_ROUTES.some(({ id }) => id === DEFAULT_ROUTE_ID)).toBe(true);
});

test.each(ROADS)("$name is where it should be, as long and as high, and can be ridden to the finish", async ({ id, name, country, km, highestM, steepest = 0.13 }) => {
  const route = (await loadFamous(`famous-${id}`))!;
  expect(route.name).toBe(name);
  expect(countryAt(route.location!.latitude, route.location!.longitude)).toBe(country);
  expect(route.location!.country).toBe(country); // or the borders would be loaded for it
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  expect(Math.abs(road.lengthM - FAMOUS_ROUTES.find((summary) => summary.id === route.id)!.lengthM)).toBeLessThan(1);
  expect(Math.abs(road.lengthM / 1000 - km)).toBeLessThan(0.5 + km * 0.03);
  expect(Math.abs(road.samples.reduce((most, { height }) => Math.max(most, height), 0) - highestM)).toBeLessThan(6);
  expect(road.samples.reduce((most, { gradientPercent }) => Math.max(most, Math.abs(gradientPercent)), 0)).toBeLessThan(steepest * 100 + 3);

  const world = new World(road, 1, undefined, country);
  const last = world.stretches.length - 1;
  expect([last - 1, last].flatMap((i) => world.stretch(i).roadside.arches.map(({ text }) => text))).toContain("FINISH");
  expect(world.stretch(0).roadside.treats.map(({ kind }) => kind)).not.toContain("duck"); // the country has snacks of its own
});

// The published lengths, as the stages were raced.
const TOUR_2026 = [19.6, 168.5, 195.9, 181.9, 158.3, 186.2, 175.1, 180.4, 154.6, 166.6, 161.3, 179.1, 205.8, 155.3, 183.9, 26, 174.7, 185.2, 127.9, 170.9, 88.7];

test("the French Grand Tour 2026 has all its stages, in their order", () => {
  const { name, routes } = COLLECTIONS[0]!;
  expect(name).toBe("French Grand Tour 2026");
  expect(routes.map((route) => Number(/^Stage (\d+): /.exec(route.name)?.[1]))).toEqual(TOUR_2026.map((_, i) => i + 1));
});

test.each(TOUR_2026.map((km, i) => ({ stage: i + 1, km })))("stage $stage is about as long as the real one, and can be ridden", async ({ stage, km }) => {
  const summary = COLLECTIONS[0]!.routes[stage - 1]!;
  const route = (await loadStage(summary.id))!;
  expect(route.name).toBe(summary.name);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  expect(Math.abs(road.lengthM - summary.lengthM)).toBeLessThan(1);
  expect(Math.abs(road.lengthM / 1000 / km - 1)).toBeLessThan(0.08);
  expect(road.samples.reduce((most, { gradientPercent }) => Math.max(most, Math.abs(gradientPercent)), 0)).toBeLessThan(18);
});

test("the climb at the end of a one-way road is not there at its start", async () => {
  const { points, isLoop } = (await loadFamous("famous-bonette"))!.segments[0]!;
  const elevation = new Elevation(new Road(points, isLoop));
  expect(elevation.toTopM(0)).toBeUndefined();
  expect(elevation.toTopM(100)).toBeGreaterThan(20_000);
});

test("the Cobbled classics can all be ridden, and every one has cobbles", async () => {
  const { routes } = COLLECTIONS.find(({ name }) => name === "Cobbled classics")!;
  expect(new Set(routes.map(({ id }) => id)).size).toBe(13);
  for (const { id } of routes) {
    const { surfaces } = (await loadFamous(id))!.segments[0]!;
    expect(surfaces!.some(([, surface]) => surface === "cobbles"), id).toBe(true);
  }
});

test("the Giants of the Alps are famous routes that can be ridden, and none is there twice", () => {
  const { routes } = COLLECTIONS.find(({ name }) => name === "Giants of the Alps")!;
  expect(routes.every((route) => FAMOUS_ROUTES.includes(route))).toBe(true);
  expect(new Set(routes).size).toBe(routes.length);
  expect(new Set(routes.map(({ country }) => country))).toEqual(new Set(["Austria", "France", "Italy", "Switzerland"]));
});

const RHINE = COLLECTIONS.find(({ name }) => name === "Along the Rhine")!;

test("the Rhine goes from the Alps to the sea, and its source is credited", () => {
  expect(RHINE.routes.map(({ name }) => Number(/^Stage (\d+): /.exec(name)?.[1]))).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
  expect(RHINE.about).toContain("Contains information from EuroVelo GPX tracks");
});

test.each(RHINE.routes.map((summary, i) => ({ stage: i + 1, summary })))("stage $stage along the Rhine starts where the last one ended, and can be ridden", async ({ stage, summary }) => {
  const placesOf = async (id: string) => {
    const route = (await loadStage(id))!;
    const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
    return { road, isLoop: route.segments[0]!.isLoop, ends: [road.samples[0]!, road.samples.at(-1)!].map(({ east, north }) => toDegrees(route.location!, east, north)) };
  };
  const { road, isLoop, ends } = await placesOf(summary.id);
  expect(isLoop).toBe(false);
  expect(Math.abs(road.lengthM - summary.lengthM)).toBeLessThan(1);
  expect(road.samples.reduce((most, { gradientPercent }) => Math.max(most, Math.abs(gradientPercent)), 0)).toBeLessThan(15);
  if (stage === 1) return;
  const before = (await placesOf(RHINE.routes[stage - 2]!.id)).ends[1]!;
  expect(Math.hypot(before.latitude - ends[0]!.latitude, before.longitude - ends[0]!.longitude)).toBeLessThan(0.05); // sometimes a ferry goes over
});

const ATLANTIC = COLLECTIONS.find(({ name }) => name === "Along the Atlantic")!;

test("the Atlantic goes through six countries, and its source is credited", async () => {
  expect(ATLANTIC.routes.map(({ name }) => Number(/^Stage (\d+): /.exec(name)?.[1]))).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect(ATLANTIC.about).toContain("Contains information from EuroVelo GPX tracks");
  const countries = await Promise.all(ATLANTIC.routes.map(async ({ id }) => (await loadStage(id))!.location!.country));
  expect(new Set(countries)).toEqual(new Set(["Norway", "United Kingdom", "Ireland", "France", "Spain", "Portugal"]));
});

test.each(ATLANTIC.routes)("$name along the Atlantic can be ridden", async (summary) => {
  const { segments } = (await loadStage(summary.id))!;
  const road = new Road(segments[0]!.points, segments[0]!.isLoop);
  expect(segments[0]!.isLoop).toBe(false);
  expect(Math.abs(road.lengthM - summary.lengthM)).toBeLessThan(1);
  expect(road.samples.reduce((most, { gradientPercent }) => Math.max(most, Math.abs(gradientPercent)), 0)).toBeLessThan(15);
  expect(road.samples.reduce((lowest, { height }) => Math.min(lowest, height), Infinity)).toBeGreaterThan(0);
});

test("only the stages of the tour are loaded as stages", async () => {
  expect(await loadStage(undefined)).toBeUndefined();
  expect(await loadStage("famous-ventoux")).toBeUndefined();
  expect(await loadFamous("tour-2026-stage-01")).toBeUndefined();
});
