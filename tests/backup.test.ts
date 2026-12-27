// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { readBackup, writeBackup } from "../src/adapters/storage/backup.ts";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import type { SavedRide } from "../src/core/ride/ride-recorder.ts";
import type { Route } from "../src/core/route/route.ts";

function browser(saved: object = {}) {
  let text = JSON.stringify(saved);
  return new BrowserStorage({ getItem: () => text, setItem: (_, value) => void (text = value) });
}
const program = (id: string) => ({ id, name: id, steps: [{ durationS: 60 }], cues: [] });
const route: Route = {
  format: "watt-fee-route", version: 1, id: "a", name: "Home", seed: 1, generatorVersion: 1, setting: {},
  segments: [{ id: "s", isLoop: false, points: [[0, 0, 0], [500, 0, 5], [1000, 0, 5], [1500, 0, 0]] }],
};
const ride: SavedRide = {
  id: "r", routeName: "Home", isPretend: false, fit: Uint8Array.from({ length: 70_000 }, (_, i) => i % 256),
  summary: { startS: 100, endS: 200, movingS: 100, distanceM: 900, climbM: 3, descentM: 1, average: { powerW: 150 }, highest: {} },
};
const old = { version: 1, profile: { name: "Sam", riderKg: 70, bikeKg: 8, ftpW: 210 }, settings: { hillFeel: 0.3, routeId: "a" }, workouts: [program("one"), program("two")], later: 1 };

test("everything comes along to an empty browser", () => {
  const { data, routes, rides } = readBackup(writeBackup({ data: browser(old).loadAll(), routes: [route], rides: [ride] }));
  const store = browser();
  store.addAll(data);
  expect(store.loadAll()).toEqual(expect.objectContaining(old));
  expect(routes).toEqual([route]);
  expect(rides).toEqual([ride]);
});

test("the settings of the file win, and training programs are added once", () => {
  const store = browser({ version: 1, profile: { riderKg: 60, bikeKg: 9 }, settings: { hillFeel: 1, steadyPowerW: 150 }, workouts: [program("two"), program("three")] });
  store.addAll(old);
  store.addAll(old);
  expect(store.load()).toEqual({ name: "Sam", riderKg: 70, bikeKg: 8, ftpW: 210 });
  expect(store.loadFtp()).toBe(210);
  expect([store.loadHillFeel(), store.loadSteadyPower()]).toEqual([0.3, 150]);
  expect(store.loadWorkouts().map(({ id }) => id)).toEqual(["two", "three", "one"]);
});

test("a file with impossible settings does not replace good ones", () => {
  const store = browser(old);
  store.addAll({ profile: { riderKg: "heavy" }, settings: null, workouts: ["?"] });
  expect(store.loadAll()).toEqual(old);
});

test("other files, newer files and damaged files are refused", () => {
  for (const text of ["", "null", "[]", "{}", "<gpx/>", '{"format":"watt-fee-route"}']) expect(() => readBackup(text), text).toThrow("not a file with saved data");
  expect(() => readBackup('{"format":"watt-fee-backup","version":2}')).toThrow("newer version");
  expect(() => readBackup('{"format":"watt-fee-backup","version":1,"data":[],"routes":[]}')).toThrow("damaged");
  const far = { ...route, segments: [{ ...route.segments[0]!, points: [[0, 0, 0], [1e9, 0, 0], [2e9, 0, 0], [3e9, 0, 0]] }] } as Route;
  for (const bad of [{ ...route, segments: [] }, far]) expect(() => readBackup(writeBackup({ data: {}, routes: [bad], rides: [] }))).toThrow("A route in this file is damaged");
});

test("a file from before rides were in it can be loaded, and a damaged ride is noticed", () => {
  expect(readBackup(JSON.stringify({ format: "watt-fee-backup", version: 1, data: old, routes: [] })).rides).toEqual([]);
  for (const bad of [null, {}, { ...ride, fit: "?" }, { ...ride, fit: "" }, { ...ride, summary: {}, fit: "AAAA" }]) {
    expect(() => readBackup(JSON.stringify({ format: "watt-fee-backup", version: 1, data: old, routes: [], rides: [bad] }))).toThrow("A ride in this file is damaged");
  }
});
