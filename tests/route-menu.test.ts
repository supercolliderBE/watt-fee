// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { countryAt } from "../src/adapters/places/country.ts";
import { FIRST_ROUTE } from "../src/core/route/first-route.ts";
import { groupRoutes } from "../src/ui/route-menu.ts";

test("knows countries, also close to a border", () => {
  expect(countryAt(46.5286, 10.453)).toBe("Italy"); // the Stelvio pass, 2 km from Switzerland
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
