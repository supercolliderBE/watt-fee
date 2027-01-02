// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { distanceMarks } from "../src/ui/distance-marks.ts";

const texts = (lengthM: number) => distanceMarks(lengthM).map((mark) => mark.text);

test("distances along a route are round, few, and end with its length", () => {
  expect(texts(4150)).toEqual(["0", "1", "2", "3", "4.2 km"]);
  expect(texts(2300)).toEqual(["0", "0.5", "1", "1.5", "2", "2.3 km"]);
  expect(texts(43000)).toEqual(["0", "10", "20", "30", "43.0 km"]);
  expect(texts(100_000)).toEqual(["0", "20", "40", "60", "80", "100.0 km"]);
  expect(distanceMarks(4000)[1]).toEqual({ at: 0.25, text: "1" });
});
