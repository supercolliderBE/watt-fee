// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { Elevation } from "../src/core/route/elevation.ts";
import { readWorkoutFile } from "../src/adapters/files/workout-file.ts";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";
import { Ride } from "../src/core/ride/ride.ts";
import { TargetControl } from "../src/core/ride/target-control.ts";
import type { Route } from "../src/core/route/route.ts";
import { WorkoutRun } from "../src/core/workout/workout-run.ts";
import { durationOf, WorkoutProblem, type Workout } from "../src/core/workout/workout.ts";

const readText = (text: string) => readWorkoutFile(new TextEncoder().encode(text));
const file = (steps: string, more = "") => `<?xml version="1.0"?><workout_file><name>Sweet &amp; short</name><sportType>bike</sportType>${more}<workout>${steps}</workout></workout_file>`;

test("reads every kind of step of a ZWO file", () => {
  const { name, steps, cues } = readText(file(`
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
    file('<SteadyState Duration="60" Power="1"/>').replace("bike", "run")]) expect(() => readText(bad), bad).toThrow(WorkoutProblem);
});

const erg = (unit: string, more = "") => `[COURSE HEADER]\r\nVERSION = 2\r\nDESCRIPTION = Two steps\r\n${more}MINUTES ${unit}\r\n[END COURSE HEADER]\r\n[COURSE DATA]\r\n0.00\t100\r\n5.00\t150\r\n5.00\t200\r\n5.33\t200\r\n[END COURSE DATA]\r\n[COURSE TEXT]\r\n10\tSpin the legs\t10\r\n[END COURSE TEXT]\r\n`;

test("reads ERG files in watts and MRC files in percent", () => {
  const powers = (text: string) => readText(text).steps.map(({ power }) => power);
  expect(readText(erg("WATTS"))).toEqual({
    name: "Two steps", cues: [{ atS: 10, text: "Spin the legs" }],
    steps: [{ durationS: 300, power: { from: 100, to: 150, isWatts: true } }, { durationS: 20, power: { from: 200, to: 200, isWatts: true } }],
  });
  expect(powers(erg("PERCENT"))).toEqual([{ from: 1, to: 1.5 }, { from: 2, to: 2 }]);
  expect(powers(erg("WATTS", "FTP = 200\r\n"))).toEqual([{ from: 0.5, to: 0.75 }, { from: 1, to: 1 }]);
});

/** Makes a FIT file. Each message has a kind, and fields with an id, a size and a value. */
function fit(messages: [kind: number, fields: [id: number, size: number, value: number | string][]][], isLittle = true): Uint8Array {
  const body: number[] = [];
  const push = (value: number, size: number) => {
    const bytes = Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** i) % 256);
    body.push(...(isLittle ? bytes : bytes.reverse()));
  };
  for (const [kind, fields] of messages) {
    body.push(0x40, 0, isLittle ? 0 : 1);
    push(kind, 2);
    body.push(fields.length, ...fields.flatMap(([id, size, value]) => [id, size, typeof value === "string" ? 7 : ({ 1: 0, 2: 0x84, 4: 0x86 } as Record<number, number>)[size]!]), 0);
    for (const [, size, value] of fields) {
      if (typeof value === "string") body.push(...new TextEncoder().encode(value.padEnd(size, "\0")));
      else push(value, size);
    }
  }
  const head = [14, 16, 0, 0, body.length % 256, Math.floor(body.length / 256), 0, 0, ...new TextEncoder().encode(".FIT"), 0, 0];
  return new Uint8Array([...head, ...body, 0, 0]);
}
const EMPTY = 0xffffffff;
const fitStep = (durationKind: number, duration: number, target: number, value: number, low = EMPTY, high = EMPTY): [number, [number, number, number | string][]] =>
  [27, [[1, 1, durationKind], [2, 4, duration], [3, 1, target], [4, 4, value], [5, 4, low], [6, 4, high]]];

test.each([true, false])("reads FIT programs, with repeats in repeats (little endian: %s)", (isLittle) => {
  const read = readWorkoutFile(fit([
    [0, [[0, 1, 5]]], [26, [[4, 1, 2], [8, 16, "Over-unders"]]],
    [27, [[0, 16, "Warm up"], ...fitStep(0, 600_000, 4, 0, 50, 60)[1]]],
    fitStep(0, 60_000, 4, 0, 1190, 1210), // 200 W
    fitStep(0, 30_000, 4, 2), // zone 2
    fitStep(6, 1, 2, 2), // both again
    fitStep(0, 120_000, 3, 0, 85, 95), // only cadence
    fitStep(6, 1, 2, 2),
  ], isLittle));
  const [hard, zone] = [{ durationS: 60, power: { from: 200, to: 200, isWatts: true } }, { durationS: 30, power: { from: 0.65, to: 0.65 } }];
  const block = [hard, zone, hard, zone, { durationS: 120, cadenceRpm: 90 }];
  expect(read).toEqual({ name: "Over-unders", cues: [{ atS: 0, text: "Warm up" }], steps: [{ durationS: 600, power: { from: 0.55, to: 0.55 } }, ...block, ...block] });
});

test("explains which FIT files cannot be used", () => {
  const step = fitStep(0, 60_000, 4, 0, 90, 90);
  expect(() => readWorkoutFile(fit([[0, [[0, 1, 4]]], step]))).toThrow("recorded ride");
  expect(() => readWorkoutFile(fit([[26, [[4, 1, 1]]], step]))).toThrow("running");
  expect(() => readWorkoutFile(fit([step, fitStep(5, EMPTY, 2, 0)]))).toThrow("Step 2");
  expect(() => readWorkoutFile(fit([step, ...Array.from({ length: 9 }, () => fitStep(6, 0, 2, 1000))]))).toThrow("too many");
  expect(() => readWorkoutFile(fit([step]).slice(0, 40))).toThrow("damaged");
});

test("steps in watts do not follow FTP, but can be made easier", () => {
  const run = new WorkoutRun({ id: "w", name: "Watts", cues: [], steps: [{ durationS: 60, power: { from: 200, to: 200, isWatts: true } }] });
  expect(run.targetW).toBe(200);
  run.intensity = 0.9;
  expect(run.targetW).toBe(180);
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

describe("a road that is shorter than the program", () => {
  // 600 m, with a climb of 5 % in the last part.
  const points = Array.from({ length: 31 }, (_, i) => [i * 20, 0, Math.max(0, i - 15)]);
  const start = (isEndless: boolean, keepsLeft = false) => {
    const ride = new Ride({ id: "r", name: "Short", seed: 1, segments: [{ id: "s", points, isLoop: false }] } as unknown as Route, [{ id: "me", massKg: 80 }], keepsLeft);
    const rider = ride.riders[0]!;
    rider.powerW = 300;
    ride.isEndless = isEndless;
    return { ride, rider };
  };

  test.each([["right", 1], ["left", -1]] as const)("is ridden there and back on the %s, without a jump", (_, side) => {
    const { ride, rider } = start(true, side < 0);
    const drawnAt = () => {
      const { east, north, height, heading } = ride.shownAt(rider);
      return { height, heading, east: east + Math.sin(heading) * rider.position.offsetM, north: north - Math.cos(heading) * rider.position.offsetM };
    };
    let previous = drawnAt();
    let [fastest, fastestInTurn, turned] = [0, 0, 0];
    const seen = new Set<string>();
    while (ride.lap < 4) {
      ride.advance(0.05);
      const now = drawnAt();
      expect(Math.hypot(now.east - previous.east, now.north - previous.north)).toBeLessThan(rider.speedMps * 0.05 * 1.3 + 0.05);
      expect(Math.abs(now.height - previous.height)).toBeLessThan(0.1);
      const turn = Math.atan2(Math.sin(now.heading - previous.heading), Math.cos(now.heading - previous.heading));
      expect(Math.abs(turn)).toBeLessThan(0.1);
      if (ride.isTurning) [fastestInTurn, turned] = [Math.max(fastestInTurn, Math.hypot(now.east - previous.east, now.north - previous.north) / 0.05), turned + turn];
      fastest = Math.max(fastest, rider.speedMps);
      if (!ride.isTurning && rider.position.distanceM > 200 && rider.position.distanceM < 220) seen.add(`${Math.sign(Math.cos(now.heading))} ${Math.sign(now.north)}`);
      previous = now;
    }
    expect(turned).toBeCloseTo(side * 3 * Math.PI, 1); // three half turns, all away from that side
    expect(fastestInTurn).toBeLessThan(11);
    expect(fastest).toBeGreaterThan(9);
    expect([...seen].sort()).toEqual(side > 0 ? ["-1 1", "1 -1"] : ["-1 -1", "1 1"]); // always on that side
  });

  test("goes down on the way back where it went up", () => {
    const { ride, rider } = start(true);
    while (rider.position.distanceM < 500) ride.advance(0.1);
    expect(ride.roadAt(rider).gradientPercent).toBeCloseTo(5, 0);
    while (!rider.position.isBack || rider.position.distanceM > 500) ride.advance(0.1);
    expect(ride.roadAt(rider).gradientPercent).toBeCloseTo(-5, 0);
    expect(ride.roadAt(rider, 50).height).toBeLessThan(ride.roadAt(rider).height);
    const [there, back] = [new Elevation(ride.road), new Elevation(ride.road, true)];
    expect([there.climbPerLapM, back.climbPerLapM].map(Math.round)).toEqual([15, 0]);
  });

  test("can still have a finish, on the way back too", () => {
    const { ride, rider } = start(true);
    while (!rider.position.isBack) ride.advance(1);
    expect(ride.isFinished).toBe(false);
    ride.isEndless = false;
    while (!ride.isFinished) ride.advance(0.1);
    expect([ride.lap, ride.hasJustFinished]).toEqual([2, true]);
  });

  test("ends at the finish without a program, and does not brake before it", () => {
    const { ride, rider } = start(false);
    let fastest = 0;
    while (!ride.isFinished) {
      fastest = rider.speedMps;
      ride.advance(0.1);
    }
    expect(fastest).toBeGreaterThan(5.5);
    expect(rider.riddenM - ride.road.lengthM).toBeLessThan(2);
  });

  test("goes on after the finish: over the roundabout and back, without a stop or a hard knock", () => {
    const { ride, rider } = start(false);
    while (!ride.isFinished) ride.advance(0.1);
    expect(ride.hasJustFinished).toBe(true);
    let [slowest, hardest, before] = [Infinity, 0, rider.speedMps];
    while (ride.lap < 3) {
      ride.advance(0.1);
      [slowest, hardest] = [Math.min(slowest, rider.speedMps), Math.max(hardest, before - rider.speedMps)];
      before = rider.speedMps;
      if (ride.lap > 1) expect(ride.hasJustFinished).toBe(false); // only once
    }
    expect(slowest).toBeGreaterThan(4);
    expect(hardest).toBeLessThan(0.6);
  });
});

test("programs and FTP are kept beside everything else", () => {
  let saved = '{"version":1,"profile":{"riderKg":70,"bikeKg":8},"workouts":[{"id":"new","kind":"unknown"}]}';
  const store = new BrowserStorage({ getItem: () => saved, setItem: (_, value) => void (saved = value) });
  store.saveFtp(230);
  store.saveWorkout(workout);
  store.save({ riderKg: 71, bikeKg: 8 });
  expect([store.loadFtp(), store.loadWorkouts()]).toEqual([230, [workout]]);
  store.removeWorkout("w");
  expect(store.loadWorkouts()).toEqual([]);
  expect(JSON.parse(saved).workouts).toEqual([{ id: "new", kind: "unknown" }]);
});
