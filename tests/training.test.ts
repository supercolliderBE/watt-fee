// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { merged } from "../src/adapters/storage/merge.ts";
import { daysAgo, findRide, findWorkout, nextRide, ridesOf, testFor, trainingNow, type TrainingRide } from "../src/core/workout/collection.ts";
import { TRAINING } from "../src/core/workout/collections/all.ts";
import { RAISE_THE_ROOF } from "../src/core/workout/collections/raise-the-roof.ts";
import { isFtpTest, LIGHT_RAMP_TEST, RAMP_TEST } from "../src/core/workout/ftp-test.ts";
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

/** The list in SPEC.md: level, weeks, rides a week, and the shortest and longest ride in minutes. */
const PLANNED: Record<string, [string, number, number, number, number]> = {
  "First Weeks": ["easy", 4, 3, 30, 40],
  "Easy Does It": ["easy", 6, 3, 30, 45],
  "Short on Time": ["medium", 6, 2, 30, 40],
  "Raise the Roof": ["medium", 6, 4, 45, 75],
  "Mountain Legs": ["medium", 6, 3, 45, 75],
  "Slow Cooker": ["medium", 8, 3, 60, 90],
  "The Long Build": ["advanced", 12, 4, 40, 90],
  "The Big Day": ["advanced", 8, 3, 45, 120],
  "Pop the Cork": ["advanced", 4, 3, 40, 60],
};
/** Hard minutes count more, like in most ways to measure training. An FTP test counts as nothing. */
const loadOf = (rides: TrainingRide[]) => rides.reduce((sum, { workout }) => sum + (workout?.steps ?? []).reduce((all, { durationS, power }) => all + durationS * ((power!.from + power!.to) / 2) ** 2, 0), 0);

test("all collections in SPEC.md are there", () => expect(TRAINING.map(({ name }) => name)).toEqual(Object.keys(PLANNED)));

test.each(TRAINING.map((of) => [of.name, of] as const))("%s is what the list in SPEC.md says", (name, of) => {
  const [level, weeks, ridesAWeek, shortest, longest] = PLANNED[name]!;
  expect(of.level).toBe(level);
  expect(of.weeks.map(({ rides }) => rides.length)).toEqual(Array.from({ length: weeks }, () => ridesAWeek));
  const programs = ridesOf(of).flatMap(({ workout }) => workout ?? []);
  for (const workout of programs) {
    const minutes = durationOf(workout) / 60;
    expect(minutes, workout.name).toBeGreaterThanOrEqual(shortest);
    expect(minutes, workout.name).toBeLessThanOrEqual(longest);
    // Easy means that nobody has to gasp, and Slow Cooker promises to stay calm too.
    const most = name === "Slow Cooker" ? 0.8 : level === "easy" ? 0.85 : 1.5;
    expect(Math.max(...workout.steps.map(({ power }) => Math.max(power!.from, power!.to))), workout.name).toBeLessThanOrEqual(most);
    for (const { text } of workout.cues) expect(text.length, text).toBeLessThanOrEqual(32); // it has one line on the screen
  }
  expect(new Set(programs.map((ride) => ride.name)).size).toBe(programs.length);
});

test("every fourth week is lighter, if a collection is long enough", () => {
  for (const { name, weeks } of TRAINING.filter(({ weeks }) => weeks.length >= 6)) {
    const loads = weeks.map(({ rides }) => loadOf(rides));
    expect(loads[3], name).toBeLessThan(loads[2]! * 0.85);
    expect(loads[4], name).toBeGreaterThan(loads[3]! * 1.1);
  }
});

test("programs are found again by their id, also a test in a collection", () => {
  const [first, second] = ridesOf(RAISE_THE_ROOF);
  expect(findWorkout(TRAINING, second!.id)).toBe(second!.workout);
  expect(findWorkout(TRAINING, RAMP_TEST.id)).toBe(RAMP_TEST);
  const light = testFor(first!, LIGHT_RAMP_TEST);
  expect(findWorkout(TRAINING, light.id)).toEqual(light);
  expect(isFtpTest(light)).toBe(true);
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

test("knows which training a rider follows, what they did last, and what comes next", () => {
  const store = storage();
  const now = () => trainingNow(TRAINING, store.loadTrainingId(), store.loadDoneAt());
  expect(now()).toBeUndefined();
  const rides = ridesOf(RAISE_THE_ROOF);
  store.saveTrainingId(RAISE_THE_ROOF.id); // started, but nothing done yet
  expect(now()).toEqual({ collection: RAISE_THE_ROOF, done: 0, count: 24, next: { ride: rides[0], week: 1 } });
  store.saveDone(rides.slice(0, 4).map(({ id }) => id), true);
  expect(now()).toMatchObject({ done: 4, last: { ride: rides[3] }, next: { ride: rides[4], week: 2 } });
  store.saveDone(rides.map(({ id }) => id), true);
  expect(now()?.next).toBeUndefined();
  store.saveTrainingId("");
  expect(now()).toBeUndefined();
});

test("without a choice, the training is the one that was ridden last and is not complete", () => {
  const [first, other] = [TRAINING[0]!, TRAINING[1]!];
  const [a, b] = [ridesOf(first)[0]!, ridesOf(other)[1]!];
  expect(trainingNow(TRAINING, undefined, new Map([[a.id, 2000], [b.id, 1000]]))).toMatchObject({ collection: first, last: { ride: a, atMs: 2000 } });
  const complete = ridesOf(first).map(({ id }): [string, number] => [id, 3000]);
  expect(trainingNow(TRAINING, undefined, new Map([...complete, [b.id, 1000]]))?.collection).toBe(other);
});

test("counts days as on a calendar", () => {
  const evening = new Date(2026, 11, 29, 23, 30).getTime();
  expect([0, 1, 48].map((hours) => daysAgo(evening, evening + hours * 3_600_000))).toEqual(["today", "yesterday", "2 days ago"]);
});
