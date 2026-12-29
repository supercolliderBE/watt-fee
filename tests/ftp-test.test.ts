// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { FTP_TESTS, highestFtp, LIGHT_RAMP_TEST, RAMP_TEST, suitableTest, TWENTY_MINUTE_TEST, watchTest } from "../src/core/workout/ftp-test.ts";
import { HillControl } from "../src/core/ride/hill-control.ts";
import { WorkoutRun } from "../src/core/workout/workout-run.ts";
import { durationOf, isWorkout, needsFtp } from "../src/core/workout/workout.ts";

/** Rides like the game does: about 60 times a second. */
const WARM_UP_S = 300;
const start = (workout = RAMP_TEST) => {
  const run = new WorkoutRun(workout, 200);
  const result = watchTest(run);
  const go = (seconds: number, powerW: number | "unknown" | "target" = "target", cadenceRpm = 85) => {
    for (let i = 0; i < seconds * 60 && !result.isOver; i++) {
      const watts = powerW === "target" ? run.targetW ?? 0 : powerW === "unknown" ? undefined : powerW;
      run.advance(1 / 60, { powerW: watts, cadenceRpm });
      result.add(1 / 60, watts);
    }
  };
  return { run, result, go };
};

test("the ramp tests can be ridden without knowing an FTP", () => {
  for (const workout of [RAMP_TEST, LIGHT_RAMP_TEST]) expect([isWorkout(workout), needsFtp(workout)]).toEqual([true, false]);
  expect([highestFtp(RAMP_TEST), highestFtp(LIGHT_RAMP_TEST)]).toEqual([300, 188]);
});

test("FTP is 75 % of the best minute", () => {
  const { run, result, go } = start();
  go(3 + WARM_UP_S + 6 * 60); // six whole steps: 100 to 200 W
  expect(run.targetW).toBeGreaterThanOrEqual(200);
  expect(result.isOver).toBe(false);
  go(10, 0, 0);
  expect(result.isOver).toBe(true);
  expect(result.result?.measuredW).toBeGreaterThanOrEqual(199);
  expect(result.result?.measuredW).toBeLessThanOrEqual(201);
  expect(result.result?.ftpW).toBe(150);
});

test("a stop in the warm-up is not the end, and hard work there does not count", () => {
  const { run, result, go } = start();
  go(120, 390);
  go(20, 0, 0);
  expect([run.isWaiting, result.isOver, result.result?.ftpW]).toEqual([true, false, undefined]);
  go(3 + 180 + 5);
  expect(run.isWaiting).toBe(false);
});

test("without a whole minute of measured power there is no result", () => {
  const { result, go } = start();
  go(3 + WARM_UP_S + 50);
  go(5, "unknown");
  go(50);
  expect(result.result?.ftpW).toBeUndefined();
  go(15);
  expect(result.result?.ftpW).toBeGreaterThan(70);
});

test("ends by itself at the last step", () => {
  const { run, result, go } = start();
  go(3600);
  expect([run.isDone, result.isOver, result.result?.ftpW]).toEqual([true, true, 300]);
});

test("suggests a test that fits the rider", () => {
  expect(suitableTest({ riderKg: 80, ftpW: 140 })).toBe(LIGHT_RAMP_TEST);
  expect(suitableTest({ riderKg: 55, ftpW: 230 })).toBe(RAMP_TEST);
  expect(suitableTest({ riderKg: 55 })).toBe(LIGHT_RAMP_TEST);
  expect(suitableTest({ riderKg: 80 })).toBe(RAMP_TEST);
  expect(suitableTest({ riderKg: 80, ftpW: 310 })).toBe(TWENTY_MINUTE_TEST);
});

const LONG_WARM_UP_S = durationOf(TWENTY_MINUTE_TEST) - 1200;

test("the 20-minute test gives 95 % of the average, also above the limit of the trainer", () => {
  const { run, result, go } = start(TWENTY_MINUTE_TEST);
  go(3 + LONG_WARM_UP_S + 0.1);
  expect([run.targetW, run.step.step.isSteady]).toEqual([undefined, true]);
  go(600, 440);
  expect(result.note).toBe("Average so far: 440 W");
  go(5, "unknown");
  go(300, 460);
  expect([result.isOver, result.result]).toEqual([false, undefined]);
  go(400, 460);
  expect([run.isDone, result.isOver]).toEqual([true, true]);
  expect(result.result).toMatchObject({ measuredW: 450, ftpW: 427, percent: 95 });
});

test("a 20-minute test that is not complete, or not measured, has no result", () => {
  const stopped = start(TWENTY_MINUTE_TEST);
  stopped.go(3 + LONG_WARM_UP_S + 900, 250);
  stopped.go(5, 0, 0);
  expect([stopped.result.isOver, stopped.result.result]).toEqual([true, undefined]);
  const unknown = start(TWENTY_MINUTE_TEST);
  unknown.go(3 + LONG_WARM_UP_S + 600, 250);
  unknown.go(700, "unknown");
  expect([unknown.run.isDone, unknown.result.result]).toEqual([true, undefined]);
});

test("the slope of a test does not follow how strong the rider wants to feel hills", () => {
  const sent: number[] = [];
  const hills = new HillControl({ setGradient: (percent) => void sent.push(percent), release: () => {}, onEvent: () => () => {} });
  hills.feel = 0;
  hills.update(1, 1000, 1);
  expect(sent).toEqual([1]);
});

test("every test is known", () => expect(new Set(FTP_TESTS.map(({ id }) => id)).size).toBe(3));
