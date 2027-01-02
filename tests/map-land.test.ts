// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { shadeOf } from "../src/ui/map-land.ts";

test("slopes to the north-west are light on the map, those to the south-east dark, and flat land is neither", () => {
  expect(shadeOf(100, 100, 100, 100, 50)).toBe(0);
  expect(shadeOf(100, 110, 100, 110, 50)).toBeGreaterThan(0); // it goes up to the south-east, so it faces the light
  expect(shadeOf(110, 100, 110, 100, 50)).toBeLessThan(0);
  expect(shadeOf(0, 5000, 0, 5000, 50)).toBeLessThan(0.5); // a cliff is not white
});
