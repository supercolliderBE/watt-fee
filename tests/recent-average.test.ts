// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { RecentAverage } from "../src/core/recent-average.ts";

test("averages the last 3 seconds, and knows nothing without recent readings", () => {
  const power = new RecentAverage();
  expect(power.get(0)).toBeUndefined();
  power.update(100, 0);
  power.update(200, 1000);
  power.update(undefined, 1500);
  expect(power.get(1500)).toBe(150);
  expect(power.get(3500)).toBe(200);
  expect(power.get(4000)).toBeUndefined();
  power.update(300, 5000);
  expect(power.get(5000)).toBe(300);
  power.clear();
  expect(power.get(5000)).toBeUndefined();
});
