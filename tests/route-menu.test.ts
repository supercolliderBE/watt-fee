// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { countryAt, flagAt } from "../src/adapters/places/country.ts";
import { FAMOUS_ROUTES } from "../src/app/famous-routes.ts";
import { FIRST_ROUTE } from "../src/core/route/first-route.ts";
import { Road } from "../src/core/route/route.ts";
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

test("the famous routes are complete, and as long and high as the real roads", () => {
  const known: Record<string, [country: string, km: number, topM: number]> = {
    "Alpe d'Huez": ["France", 13.8, 1830], "Col du Tourmalet": ["France", 18.8, 2115], "Grossglockner High Alpine Road": ["Austria", 27, 2428],
    "Mont Ventoux": ["France", 21.4, 1909], "Stelvio Pass": ["Italy", 24.5, 2757],
  };
  expect(FAMOUS_ROUTES.map(({ name }) => name).sort()).toEqual(Object.keys(known).sort());
  for (const { name, location, segments } of FAMOUS_ROUTES) {
    const [country, km, topM] = known[name]!;
    const road = new Road(segments[0]!.points, segments[0]!.isLoop);
    expect(countryAt(location!.latitude, location!.longitude)).toBe(country);
    expect(Math.abs(road.lengthM / 1000 - km), name).toBeLessThan(0.5);
    expect(Math.abs(road.samples.at(-1)!.height - topM), name).toBeLessThan(5);
    expect(Math.max(...road.samples.map(({ gradientPercent }) => gradientPercent)), name).toBeLessThan(15);
  }
});
