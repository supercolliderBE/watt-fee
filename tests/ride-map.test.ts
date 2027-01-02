// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { frameAround } from "../src/ui/ride-map.ts";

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
