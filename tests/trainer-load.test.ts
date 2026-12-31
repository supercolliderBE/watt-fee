// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Devices } from "../src/app/devices.ts";
import { describeLoad, type Moment, setLoad } from "../src/app/trainer-load.ts";

const RIDER = { riderKg: 75, bikeKg: 8 };
const CLIMB: Moment = { hasStarted: true, isWaiting: false, isFinished: false, gradientPercent: 8, surface: "tarmac", speedMps: 5, program: undefined };
const PROGRAM: Moment = { ...CLIMB, program: { targetW: 150, isSteady: false, isTest: false } };

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

async function pretending() {
  const letGo = vi.fn();
  const changed = vi.fn();
  const devices = new Devices(undefined, RIDER, { log: () => {}, say: () => {}, letGo, changed });
  await devices.startPretending();
  const { current, pretend } = devices;
  const sent: string[] = [];
  vi.spyOn(pretend, "setGradient").mockImplementation(async (percent) => void sent.push(`${percent} %`));
  vi.spyOn(pretend, "setTargetPower").mockImplementation(async (watts) => void sent.push(`${Math.round(watts)} W`));
  vi.spyOn(pretend, "release").mockImplementation(async () => void sent.push("easy"));
  /** Draws pictures for some seconds, and returns the last thing that the trainer was told. */
  const ride = async (moment: Moment, seconds: number) => {
    let targetW: number | undefined;
    for (let i = 0; i < seconds * 10; i++) {
      targetW = setLoad(current, moment, Date.now());
      await vi.advanceTimersByTimeAsync(100);
    }
    return { targetW, last: sent.at(-1) };
  };
  return { devices, current, sent, ride, changed };
}

test("the trainer is left alone before the first push, and then follows the hills", async () => {
  const { sent, ride, current } = await pretending();
  await ride({ ...CLIMB, hasStarted: false }, 5);
  await ride({ ...PROGRAM, hasStarted: false }, 5);
  expect(sent).toEqual([]);
  expect((await ride(CLIMB, 5)).last).toBe("4 %"); // half of the hill, as hill feel is 50 %
  expect(sent[0]).toBe("2 %"); // and not at once
  expect(describeLoad(current, undefined)).toBe("hill on the trainer 4.0 %");
});

test("a program holds its power, and makes the trainer easy before the hills come back", async () => {
  const { sent, ride, current } = await pretending();
  expect(await ride(PROGRAM, 5)).toEqual({ targetW: 150, last: "150 W" });
  expect(describeLoad(current, 150)).toContain("holds 150 W");
  sent.length = 0;
  await ride(CLIMB, 3);
  expect(sent.slice(0, 2)).toEqual(["easy", "2 %"]);
});

test("a pause, a finish and Release all take the load away", async () => {
  for (const calm of [{ isWaiting: true }, { isFinished: true, program: undefined }]) {
    const { ride } = await pretending();
    await ride(PROGRAM, 5);
    const { targetW, last } = await ride({ ...PROGRAM, ...calm }, 5);
    expect(targetW).toBeUndefined();
    expect(last).toBe("easy");
  }
  const { ride, current, sent } = await pretending();
  await ride(CLIMB, 5);
  current.hills.release();
  sent.length = 0;
  expect((await ride(PROGRAM, 5)).targetW).toBeUndefined();
  await ride(CLIMB, 5);
  expect(sent).toEqual([]); // easy until the rider clicks Hills on
});

test("in a steady part of a test everybody gets the same slope, whatever their hill feel is", async () => {
  const { devices, ride } = await pretending();
  devices.setHillFeel(0.2);
  expect((await ride({ ...CLIMB, program: { targetW: undefined, isSteady: true, isTest: true } }, 5)).last).toBe("1 %");
});

test("the road is only felt while the rider rides freely", async () => {
  const { current, ride } = await pretending();
  const felt = vi.spyOn(current.roadFeel, "update");
  const cobbles: Moment = { ...CLIMB, surface: "cobbles" };
  const last = () => felt.mock.lastCall![0];
  await ride(cobbles, 1);
  expect(last()).toBe("cobbles");
  for (const calm of [{ isWaiting: true }, { isFinished: true }, { program: PROGRAM.program }, { program: { targetW: undefined, isSteady: false, isTest: true } }]) {
    await ride({ ...cobbles, ...calm }, 1);
    expect(last()).toBe("tarmac");
  }
  current.hills.release();
  await ride(cobbles, 1);
  expect(last()).toBe("tarmac");
});

test("devices tell what the rider does, and what is connected", async () => {
  const { devices, changed } = await pretending();
  await vi.advanceTimersByTimeAsync(5000);
  const effort = devices.effortAt(Date.now());
  expect(effort.powerW).toBeGreaterThan(50);
  expect(effort).toMatchObject({ measuredW: effort.powerW, shownW: effort.powerW, estimatedAt: undefined, heartRateBpm: undefined });
  expect(devices).toMatchObject({ isInUse: true, isPretending: true, connectedNames: [], hasBluetooth: false });
  await devices.disconnect("main");
  expect(devices.isInUse).toBe(false);
  expect(changed).toHaveBeenCalledTimes(2);
  expect(devices.effortAt(Date.now()).powerW).toBeUndefined();
});
