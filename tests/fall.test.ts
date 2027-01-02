// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { fallAlong } from "../src/world/fall.ts";

const line = [0, 10, 20, 30].map((east) => ({ east, north: 0 }));

test("a stream is steep where the land is, and its water always runs down", () => {
  const down = fallAlong(line, (east) => (east < 10 ? 0 : -(east - 10)));
  expect(down.map(({ steep }) => steep)).toEqual([0, 0.5, 1, 1]);
  expect(down[3]!.alongM).toBeCloseTo(10 + 2 * Math.hypot(10, 10));
  expect(fallAlong(line, (east) => east)[3]!.alongM).toBeLessThan(0); // the map drew it from its end to its start
});
