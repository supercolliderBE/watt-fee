// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { readZwo } from "../src/adapters/files/zwo.ts";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { Ride } from "../src/core/ride/ride.ts";
import { TargetControl } from "../src/core/ride/target-control.ts";
import type { Route } from "../src/core/route/route.ts";
import { WorkoutRun } from "../src/core/workout/workout-run.ts";
import { durationOf, WorkoutProblem, type Workout } from "../src/core/workout/workout.ts";

const file = (steps: string, more = "") => `<?xml version="1.0"?><workout_file><name>Sweet &amp; short</name><sportType>bike</sportType>${more}<workout>${steps}</workout></workout_file>`;

test("reads every kind of step of a ZWO file", () => {
  const { name, steps, cues } = readZwo(file(`
    <Warmup Duration="300" PowerLow="0.4" PowerHigh="0.7"><textevent timeoffset="20" message="It&apos;s 3 > 2"/></Warmup>
    <!-- <SteadyState Duration="9" Power="1"/> -->
    <SteadyState Duration="60.4" Power="0.9" CadenceLow="90" CadenceHigh="100"/>
    <IntervalsT Repeat="2" OnDuration="30" OffDuration="15" OnPower="1.2" OffPower="0.5" Cadence="95" CadenceResting="80"><textevent timeoffset="45" message="Again"/></IntervalsT>
    <Ramp Duration="100" PowerLow="0.9" PowerHigh="0.6"/>
    <FreeRide Duration="120" FlatRoad="1"/>
    <Cooldown Duration="200" PowerLow="0.3" PowerHigh="0.6"/>`));
  expect(name).toBe("Sweet & short");
  const interval = [{ durationS: 30, power: { from: 1.2, to: 1.2 }, cadenceRpm: 95 }, { durationS: 15, power: { from: 0.5, to: 0.5 }, cadenceRpm: 80 }];
  expect(steps).toEqual([
    { durationS: 300, power: { from: 0.4, to: 0.7 } }, { durationS: 60, power: { from: 0.9, to: 0.9 }, cadenceRpm: 95 },
    ...interval, ...interval,
    { durationS: 100, power: { from: 0.9, to: 0.6 } }, { durationS: 120 }, { durationS: 200, power: { from: 0.6, to: 0.3 } },
  ]);
  expect(cues).toEqual([{ atS: 20, text: "It's 3 > 2" }, { atS: 405, text: "Again" }]);
});

test("refuses files that are not a cycling program", () => {
  for (const bad of ["", "<gpx></gpx>", file(""), file('<SteadyState Duration="60" Power="90"/>'), file('<SteadyState Duration="99999999" Power="0.5"/>'),
    file('<SteadyState Duration="60" Power="1"/>').replace("bike", "run")]) expect(() => readZwo(bad), bad).toThrow(WorkoutProblem);
});

const workout: Workout = {
  id: "w", name: "Test", cues: [{ atS: 12, text: "Go" }],
  steps: [{ durationS: 10, power: { from: 0.5, to: 1 } }, { durationS: 20, power: { from: 3, to: 3 } }, { durationS: 10 }],
};
const pedalling = { powerW: 150, cadenceRpm: 85 };
const go = (run: WorkoutRun, seconds: number, doing: Parameters<WorkoutRun["advance"]>[1] = pedalling) => {
  for (let i = 0; i < seconds * 4; i++) run.advance(0.25, doing);
};

test("the clock runs only while the rider pedals", () => {
  const run = new WorkoutRun(workout, 200);
  go(run, 60, { powerW: 0, cadenceRpm: 0 });
  expect([run.isWaiting, run.elapsedS]).toEqual([true, 0]);
  go(run, 8);
  expect(run.isWaiting).toBe(false);
  expect(run.elapsedS).toBeCloseTo(5.25);
  expect(run.targetW).toBe(153); // halfway from 100 to 200 W
  go(run, 30, { powerW: 0, cadenceRpm: 0 });
  expect(run.isWaiting).toBe(true);
  expect(run.elapsedS).toBeLessThan(9);
});

test("knows the target, texts and end of the program", () => {
  const run = new WorkoutRun(workout, 200);
  go(run, 15);
  expect(run.step.index).toBe(1);
  expect(run.cue).toBe("Go");
  expect(run.targetW).toBe(400); // 600 W is above the safety limit
  run.intensity = 0.6;
  expect(run.targetW).toBe(360);
  run.skipStep();
  expect([run.step.index, run.targetW, run.step.next]).toEqual([2, undefined, undefined]);
  go(run, 20, { powerW: 150, cadenceRpm: undefined }); // a trainer without cadence
  expect([run.isDone, run.elapsedS]).toEqual([true, durationOf(workout)]);
});

test("the trainer gets a target once, and is made easy before the hills return", () => {
  const done: (string | number)[] = [];
  let tell: (event: { type: "released"; reason: "low-cadence" }) => void = () => {};
  const target = new TargetControl(
    { setTargetPower: (watts) => done.push(watts), release: () => done.push("release"), onEvent: (cb) => ((tell = cb), () => {}) },
    { startEasy: () => done.push("easy") });
  target.letGo();
  target.hold(150);
  target.hold(150);
  target.letGo();
  target.letGo();
  target.hold(150);
  tell({ type: "released", reason: "low-cadence" });
  target.hold(150);
  expect(done).toEqual([150, "release", "easy", 150, 150]);
});

test("a short road starts again during a long program, and can still end", () => {
  const points = Array.from({ length: 11 }, (_, i) => [i * 20, 0, 0]);
  const ride = new Ride({ id: "r", name: "Short", seed: 1, segments: [{ id: "s", points, isLoop: false }] } as unknown as Route, [{ id: "me", massKg: 80 }]);
  const rider = ride.riders[0]!;
  rider.powerW = 250;
  ride.isEndless = true;
  while (rider.riddenM < 500) ride.advance(1);
  expect([ride.lap, ride.isFinished]).toEqual([3, false]);
  expect(rider.position.distanceM).toBeCloseTo(rider.riddenM - 2 * ride.road.lengthM);
  expect(ride.roadAt(rider).east).toBeCloseTo(rider.position.distanceM, 0);
  ride.isEndless = false;
  for (let i = 0; i < 100; i++) ride.advance(1);
  expect(ride.isFinished).toBe(true);
  expect(rider.riddenM).toBeCloseTo(3 * ride.road.lengthM);
  ride.isEndless = true; // a program that starts after the finish
  ride.advance(5);
  expect(rider.riddenM).toBeGreaterThan(3 * ride.road.lengthM);
});

test("programs and FTP are kept beside everything else", () => {
  let saved = '{"version":1,"profile":{"riderKg":70,"bikeKg":8},"workouts":[{"id":"new","kind":"unknown"}]}';
  const store = new BrowserStorage({ getItem: () => saved, setItem: (_, value) => void (saved = value) });
  store.saveFtp(230);
  store.saveWorkout(workout);
  store.saveWorkoutId("w");
  store.save({ riderKg: 71, bikeKg: 8 });
  expect([store.loadFtp(), store.loadWorkouts(), store.loadWorkoutId()]).toEqual([230, [workout], "w"]);
  store.removeWorkout("w");
  store.saveWorkoutId(undefined);
  expect([store.loadWorkouts(), store.loadWorkoutId()]).toEqual([[], undefined]);
  expect(JSON.parse(saved).workouts).toEqual([{ id: "new", kind: "unknown" }]);
});
