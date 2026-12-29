// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { highestFtp, LIGHT_RAMP_TEST, RAMP_TEST, RAMP_TESTS, RampTestResult, suitsLightTest, WARM_UP_S } from "../src/core/workout/ramp-test.ts";
import { WorkoutRun } from "../src/core/workout/workout-run.ts";
import { isWorkout, needsFtp } from "../src/core/workout/workout.ts";

/** Rides like the game does: about 60 times a second. */
const start = (workout = RAMP_TEST) => {
  const run = new WorkoutRun(workout);
  const result = new RampTestResult(run);
  const go = (seconds: number, powerW: number | "unknown" | "target" = "target", cadenceRpm = 85) => {
    for (let i = 0; i < seconds * 60 && !result.isOver; i++) {
      const watts = powerW === "target" ? run.targetW ?? 0 : powerW === "unknown" ? undefined : powerW;
      run.advance(1 / 60, { powerW: watts, cadenceRpm });
      result.add(1 / 60, watts);
    }
  };
  return { run, result, go };
};

test("both tests can be ridden without knowing an FTP", () => {
  for (const workout of RAMP_TESTS) expect([isWorkout(workout), needsFtp(workout)]).toEqual([true, false]);
  expect([highestFtp(RAMP_TEST), highestFtp(LIGHT_RAMP_TEST)]).toEqual([300, 188]);
});

test("FTP is 75 % of the best minute", () => {
  const { run, result, go } = start();
  go(3 + WARM_UP_S + 6 * 60); // six whole steps: 100 to 200 W
  expect(run.targetW).toBeGreaterThanOrEqual(200);
  expect(result.isOver).toBe(false);
  go(10, 0, 0);
  expect(result.isOver).toBe(true);
  expect(result.bestMinuteW).toBeGreaterThanOrEqual(199);
  expect(result.bestMinuteW).toBeLessThanOrEqual(201);
  expect(result.ftpW).toBe(150);
});

test("a stop in the warm-up is not the end, and hard work there does not count", () => {
  const { run, result, go } = start();
  go(120, 390);
  go(20, 0, 0);
  expect([run.isWaiting, result.isOver, result.ftpW]).toEqual([true, false, undefined]);
  go(3 + 180 + 5);
  expect(run.isWaiting).toBe(false);
});

test("without a whole minute of measured power there is no result", () => {
  const { result, go } = start();
  go(3 + WARM_UP_S + 50);
  go(5, "unknown");
  go(50);
  expect(result.ftpW).toBeUndefined();
  go(15);
  expect(result.ftpW).toBeGreaterThan(70);
});

test("ends by itself at the last step", () => {
  const { run, result, go } = start();
  go(3600);
  expect([run.isDone, result.isOver, result.ftpW]).toEqual([true, true, 300]);
});

test("suggests the light test to riders with less power", () => {
  expect(suitsLightTest({ riderKg: 80, ftpW: 140 })).toBe(true);
  expect(suitsLightTest({ riderKg: 55, ftpW: 230 })).toBe(false);
  expect(suitsLightTest({ riderKg: 55 })).toBe(true);
  expect(suitsLightTest({ riderKg: 80 })).toBe(false);
});
