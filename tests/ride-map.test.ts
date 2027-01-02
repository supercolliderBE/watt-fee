// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { frameAround, labelBeside } from "../src/ui/ride-map.ts";

test("the map shows the whole route in the middle, also a long and narrow one", () => {
  for (const places of [[{ east: 0, north: 0 }, { east: 4000, north: 200 }], [{ east: -50, north: -3000 }, { east: 50, north: 9000 }]]) {
    const { west, north, widthM } = frameAround(places);
    const heightM = widthM / 1.25;
    for (const place of places) {
      expect(place.east > west && place.east < west + widthM).toBe(true);
      expect(place.north < north && place.north > north - heightM).toBe(true);
    }
    expect(west + widthM / 2).toBeCloseTo((places[0]!.east + places[1]!.east) / 2);
    expect(north - heightM / 2).toBeCloseTo((places[0]!.north + places[1]!.north) / 2);
  }
});

test("a very short route does not fill the map with a few metres", () => {
  expect(frameAround([{ east: 0, north: 0 }, { east: 10, north: 0 }]).widthM).toBeGreaterThan(300);
});

test("a number stands on the side of the road with the most room", () => {
  const place = { east: 500, north: 0, heading: 0 };
  const road = Array.from({ length: 101 }, (_, i) => ({ east: i * 10, north: 0 }));
  const other = (north: number) => road.map(({ east }) => ({ east, north }));
  expect(labelBeside(place, [...road, ...other(100)], 1000).north).toBeLessThan(0);
  expect(labelBeside(place, [...road, ...other(-100)], 1000).north).toBeGreaterThan(0);
  // Above is less room, but below is the edge of the map.
  const frame = { west: 0, north: 700, widthM: 1000 };
  expect(labelBeside(place, [...road, ...other(100)], 1000, frame).north).toBeGreaterThan(0);
});
