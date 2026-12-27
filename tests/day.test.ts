// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { birdsAwake, sunAt, sunBetween } from "../src/core/ride/day.ts";
import { daylightAt } from "../src/render/daylight.ts";

const minutes = (test: (up: number) => boolean) => Array.from({ length: 600 }, (_, i) => sunAt("changes", i * 6).up).filter(test).length / 10;

test("a day takes an hour of riding: mostly light, with ten minutes of night", () => {
  expect(sunAt("changes", 0).up).toBeGreaterThan(35);
  expect(sunAt("changes", 24 * 60).up).toBeGreaterThan(9);
  expect(minutes((up) => up > 10)).toBeCloseTo(35, 0);
  expect(minutes((up) => up < -7)).toBeCloseTo(10, 0);
  expect(sunAt("changes", 3600 + 700).up).toBeCloseTo(sunAt("changes", 700).up);
  expect(sunAt("changes", 30 * 60).towards).toBeCloseTo(270); // it sets in the west
  expect(sunAt("changes", 46.5 * 60).towards).toBeCloseTo(90); // and rises in the east
});

test("light and sky never jump, in a whole day and into the next", () => {
  const looks = Array.from({ length: 7300 }, (_, second) => daylightAt(sunAt("changes", second)));
  looks.slice(1).forEach((now, i) => {
    const before = looks[i]!;
    for (const name of ["haze", "middle", "high", "glow", "above", "below"] as const) {
      for (const part of ["r", "g", "b"] as const) expect(Math.abs(now[name][part] - before[name][part])).toBeLessThan(0.02);
    }
    for (const name of ["lightPower", "aroundPower", "glowPower", "night", "lamps"] as const) expect(Math.abs(now[name] - before[name])).toBeLessThan(0.04);
    // The light goes from the sun to the moon while neither shines.
    if (now.from.angleTo(before.from) > 0.02) expect(Math.max(now.lightPower, before.lightPower)).toBeLessThan(0.03);
    expect(now.from.y).toBeGreaterThan(0.05);
  });
});

test("other times stay as they are, and the sun goes there the short way", () => {
  expect(sunAt("night", 0)).toEqual(sunAt("night", 5000));
  expect(daylightAt(sunAt("night", 0)).night).toBe(1);
  expect((["day", "sunset", "night"] as const).map((time) => daylightAt(sunAt(time, 0)).lamps)).toEqual([0, expect.closeTo(0.4, 0), 1]);
  expect([birdsAwake(sunAt("day", 0)), birdsAwake(sunAt("night", 0))]).toEqual([1, 0]);
  expect(sunBetween({ up: 0, towards: 350 }, { up: 10, towards: 10 }, 0.5)).toEqual({ up: 5, towards: 360 });
});

test("the choice is remembered, and anything unknown is left out", () => {
  let saved = "{}";
  const store = new BrowserStorage({ getItem: () => saved, setItem: (_, value) => void (saved = value) });
  expect(store.loadTimeOfDay()).toBeUndefined();
  store.saveTimeOfDay("night");
  expect(store.loadTimeOfDay()).toBe("night");
  saved = saved.replace("night", "noon");
  expect(store.loadTimeOfDay()).toBeUndefined();
});
