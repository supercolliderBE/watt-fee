// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { sunAt } from "../src/core/ride/day.ts";
import { weatherAt } from "../src/core/ride/weather.ts";
import { daylightAt, overcast } from "../src/render/daylight.ts";

const seeds = Array.from({ length: 60 }, (_, i) => i * 17);
const ride = (seed: number, minutes = 90) => Array.from({ length: minutes * 6 }, (_, i) => weatherAt("changes", seed, i * 10));

test("a ride starts dry, and most hours have a shower but are mostly dry", () => {
  for (const seed of seeds) for (let s = 0; s < 180; s += 10) expect(weatherAt("changes", seed, s)).toEqual({ clouds: 0, falling: 0, wet: 0, white: 0 });
  const hours = seeds.map((seed) => ride(seed, 60).filter(({ falling }) => falling > 0.5).length / 360);
  expect(hours.filter((part) => part > 0).length / hours.length).toBeGreaterThan(0.7);
  expect(hours.reduce((a, b) => a + b) / hours.length).toBeLessThan(0.3);
});

test("weather comes and goes slowly: first clouds, then rain, and the road dries after it", () => {
  for (const seed of seeds) {
    const all = ride(seed);
    all.slice(1).forEach((now, i) => {
      for (const name of ["clouds", "falling", "wet", "white"] as const) expect(Math.abs(now[name] - all[i]![name])).toBeLessThan(0.2);
      if (now.falling > 0.1) expect(now.clouds).toBeGreaterThan(0.9);
    });
  }
  const all = ride(seeds.find((seed) => ride(seed, 40).some(({ falling }) => falling > 0.9))!);
  const end = all.findLastIndex(({ falling }) => falling > 0.1);
  expect(all[Math.min(all.length - 1, end + 4)]!.wet).toBeGreaterThan(0.3);
});

test("a rider can choose the weather, and it is remembered", () => {
  expect(weatherAt("dry", 1, 1500).falling).toBe(0);
  expect(weatherAt("snow", 1, 0).falling).toBe(1);
  let saved = "{}";
  const store = new BrowserStorage({ getItem: () => saved, setItem: (_, value) => void (saved = value) });
  store.saveWeather("rain");
  expect(store.loadWeather()).toBe("rain");
  saved = saved.replace("rain", "frogs");
  expect(store.loadWeather()).toBeUndefined();
});

test("clouds take away the sun and the stars, and turn on the first lamps", () => {
  const [day, night] = [daylightAt(sunAt("day", 0)), daylightAt(sunAt("night", 0))];
  expect(overcast(day, 0)).toEqual(day);
  expect(overcast(day, 1).lightPower).toBeLessThan(0.3 * day.lightPower);
  expect(overcast(day, 1).lamps).toBeGreaterThan(0);
  expect(overcast(night, 1).night).toBe(0);
});
