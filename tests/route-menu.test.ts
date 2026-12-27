// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { countryAt, flagAt } from "../src/adapters/places/country.ts";
import { FAMOUS_ROUTES } from "../src/app/famous-routes.ts";
import { FIRST_ROUTE } from "../src/core/route/first-route.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { groupRoutes } from "../src/ui/route-menu.ts";

test("knows countries, also close to a border", () => {
  expect(countryAt(46.5286, 10.453)).toBe("Italy"); // the Stelvio pass, 2 km from Switzerland
  expect(flagAt(46.5286, 10.453)).toBe("🇮🇹");
  expect(countryAt(46.6, 10.42)).toBe("Switzerland");
  expect(countryAt(55.95, -3.2)).toBe("United Kingdom");
});

test("groups routes by name of country, with the other groups last", () => {
  const places: Record<string, string> = { "Ride 10": "Italy", "Ride 2": "Italy", Old: "Country unknown", Hill: "Comes with the game", Coast: "Belgium" };
  const routes = Object.keys(places).map((name) => ({ ...FIRST_ROUTE, name }));
  const groups = groupRoutes(routes, ({ name }) => places[name]!);
  expect(groups.map(([name, inside]) => [name, inside.map((route) => route.name)])).toEqual([
    ["Belgium", ["Coast"]], ["Italy", ["Ride 2", "Ride 10"]], ["Country unknown", ["Old"]], ["Comes with the game", ["Hill"]],
  ]);
});

// Published lengths and heights, which differ a little from source to source.
const KNOWN: Record<string, [country: string, km: number, topM: number]> = {
  "Alpe d'Huez": ["France", 13.8, 1830], "Col du Tourmalet": ["France", 18.8, 2115], "Grossglockner High Alpine Road": ["Austria", 27, 2428],
  "Mont Ventoux": ["France", 21.4, 1909], "Stelvio Pass": ["Italy", 24.5, 2757], "Sa Calobra": ["Spain", 9.9, 682],
  "Gotthard Pass by the Tremola": ["Switzerland", 13.2, 2106], "Bealach na Bà": ["United Kingdom", 9, 626], Trollstigen: ["Norway", 12.2, 870],
  "Vršič Pass": ["Slovenia", 11.7, 1611], "Muur van Geraardsbergen": ["Belgium", 1.1, 104], Schauinsland: ["Germany", 14.9, 1200],
  Haleakalā: ["United States", 56.8, 3055], "Alto de Letras": ["Colombia", 80, 3679], "Mount Fuji Subaru Line": ["Japan", 24, 2305],
  "Mount Hotham": ["Australia", 29.5, 1840], "Chapman's Peak Drive": ["South Africa", 9.4, 156],
};

test("the country of every famous route has snacks of its own", () => {
  for (const { location, segments } of FAMOUS_ROUTES) {
    const country = countryAt(location!.latitude, location!.longitude)!;
    const world = new World(new Road(segments[0]!.points, segments[0]!.isLoop), 1, undefined, country);
    expect(world.stretch(0).roadside.treats.map(({ kind }) => kind), country).not.toContain("duck");
  }
});

test.each(FAMOUS_ROUTES)("the world of $name goes on to the finish", ({ segments }) => {
  const world = new World(new Road(segments[0]!.points, segments[0]!.isLoop), 1);
  const last = world.stretches.length - 1;
  expect([last - 1, last].flatMap((i) => world.stretch(i).roadside.arches.map(({ text }) => text))).toContain("FINISH");
});

test("all famous routes are there", () => {
  expect(FAMOUS_ROUTES.map(({ name }) => name).sort()).toEqual(Object.keys(KNOWN).sort());
  expect(new Set(FAMOUS_ROUTES.map(({ id }) => id)).size).toBe(FAMOUS_ROUTES.length);
});

test.each(FAMOUS_ROUTES)("$name is as long and high as the real road", ({ name, location, segments }) => {
  const [country, km, topM] = KNOWN[name]!;
  const road = new Road(segments[0]!.points, segments[0]!.isLoop);
  expect(countryAt(location!.latitude, location!.longitude)).toBe(country);
  expect(Math.abs(road.lengthM / 1000 - km)).toBeLessThan(0.5 + km * 0.03);
  expect(Math.abs(Math.max(...road.samples.map(({ height }) => height)) - topM)).toBeLessThan(6);
  expect(Math.max(...road.samples.map(({ gradientPercent }) => Math.abs(gradientPercent)))).toBeLessThan(name === "Bealach na Bà" ? 21 : 15);
});
