// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { merged } from "../src/adapters/storage/merge.ts";
import { findRide, findWorkout, nextRide, ridesOf, testFor } from "../src/core/workout/collection.ts";
import { TRAINING } from "../src/core/workout/collections/all.ts";
import { RAISE_THE_ROOF } from "../src/core/workout/collections/raise-the-roof.ts";
import { isRampTest, LIGHT_RAMP_TEST, RAMP_TEST } from "../src/core/workout/ramp-test.ts";
import { durationOf, isWorkout } from "../src/core/workout/workout.ts";

const storage = () => {
  const kept = new Map<string, string>();
  return new BrowserStorage({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) });
};

test("every ride can be ridden, in percent of FTP, and has its own id", () => {
  const rides = TRAINING.flatMap(ridesOf);
  expect(new Set(rides.map(({ id }) => id)).size).toBe(rides.length);
  for (const { name, about, workout } of rides) {
    expect(about, name).not.toBe("");
    if (!workout) continue;
    expect(isWorkout(workout), name).toBe(true);
    for (const { power } of workout.steps) {
      expect(power?.isWatts, name).toBeUndefined();
      expect(Math.max(power!.from, power!.to), name).toBeLessThanOrEqual(1.5);
    }
  }
});

test("Raise the Roof is what the list in SPEC.md says", () => {
  expect(RAISE_THE_ROOF.weeks.map(({ rides }) => rides.length)).toEqual([4, 4, 4, 4, 4, 4]);
  const minutes = ridesOf(RAISE_THE_ROOF).flatMap(({ workout }) => (workout ? [durationOf(workout) / 60] : []));
  expect(minutes).toHaveLength(22); // and two tests
  expect(Math.min(...minutes)).toBeGreaterThanOrEqual(45);
  expect(Math.max(...minutes)).toBeLessThanOrEqual(75);
});

test("week 4 is lighter than the weeks around it", () => {
  // Counts hard minutes more, like most ways to measure training.
  const loads = RAISE_THE_ROOF.weeks.map(({ rides }) => rides.reduce((sum, { workout }) => sum + (workout?.steps ?? []).reduce((all, { durationS, power }) => all + durationS * ((power!.from + power!.to) / 2) ** 2, 0), 0));
  expect(loads[3]).toBeLessThan(loads[2]! * 0.8);
  expect(loads[4]).toBeGreaterThan(loads[2]!);
});

test("programs are found again by their id, also a test in a collection", () => {
  const [first, second] = ridesOf(RAISE_THE_ROOF);
  expect(findWorkout(TRAINING, second!.id)).toBe(second!.workout);
  expect(findWorkout(TRAINING, RAMP_TEST.id)).toBe(RAMP_TEST);
  const light = testFor(first!, LIGHT_RAMP_TEST);
  expect(findWorkout(TRAINING, light.id)).toEqual(light);
  expect(isRampTest(light)).toBe(true);
  expect(findRide(TRAINING, light.id)?.ride).toBe(first);
  for (const id of [undefined, "", "something else", first!.id]) expect(findWorkout(TRAINING, id)).toBeUndefined();
});

test("remembers what is done, and knows what is next", () => {
  const store = storage();
  const [first, second, third] = ridesOf(RAISE_THE_ROOF);
  expect(nextRide(RAISE_THE_ROOF, store.loadDone())).toBe(first);
  store.saveDone([first!.id, second!.id], true);
  expect(nextRide(RAISE_THE_ROOF, store.loadDone())).toBe(third);
  store.saveDone([first!.id], false);
  expect([...store.loadDone()]).toEqual([second!.id]);
  store.saveDone(ridesOf(RAISE_THE_ROOF).map(({ id }) => id), true);
  expect(nextRide(RAISE_THE_ROOF, store.loadDone())).toBeUndefined();
});

test("rides that were done in two places are put together", () => {
  const [here, there] = [storage(), storage()];
  here.saveDone(["a"], true);
  there.saveDone(["b"], true);
  expect(Object.keys(merged(here.loadAll(), there.loadAll()).done as object).sort()).toEqual(["a", "b"]);
  here.save({ riderKg: 70, bikeKg: 8 });
  here.addAll(there.loadAll());
  expect([...here.loadDone()].sort()).toEqual(["a", "b"]);
});
