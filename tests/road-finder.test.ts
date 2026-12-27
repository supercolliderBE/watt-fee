// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { RoadFinder } from "../src/core/route/road-finder.ts";
import { randomNumbers } from "../src/world/random.ts";

test("finds the same nearest place as looking at all of them, also when asked again in the same block", () => {
  const random = randomNumbers(7);
  const places = Array.from({ length: 300 }, () => ({ east: (random() - 0.5) * 4000, north: (random() - 0.5) * 900 }));
  const finder = new RoadFinder(places, 50);
  for (let i = 0; i < 3000; i++) {
    const [east, north, reachM] = [(random() - 0.5) * 5000, (random() - 0.5) * 2500, [10, 60, 400][i % 3]!];
    const isAllowed = (index: number) => i % 2 === 0 || index % 3 === 0;
    const away = places.map((place, index) => (isAllowed(index) ? Math.hypot(place.east - east, place.north - north) : Infinity));
    const best = Math.min(...away);
    const found = finder.nearest(east, north, reachM, isAllowed);
    expect(found?.index).toBe(best < reachM ? away.indexOf(best) : undefined);
    expect(finder.isClear(east, north, 60)).toBe(places.every((place) => Math.hypot(place.east - east, place.north - north) >= 60));
  }
});

test("a finder without any places finds nothing", () => {
  const finder = new RoadFinder([], 50);
  expect(finder.nearest(3, 4, 600)).toBeUndefined();
  expect(finder.isClear(3, 4, 60)).toBe(true);
});
