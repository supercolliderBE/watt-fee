// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LoadControl, type LoadEvent } from "../src/core/load-control.ts";
import type { ConnectionState, TrainerReading } from "../src/core/trainer.ts";

/** Records what it is told to do. */
class FakeTrainer {
  sent: (string | number)[] = [];
  failNext = false;
  sendReading: (r: TrainerReading) => void = () => {};
  sendState: (s: ConnectionState) => void = () => {};
  private async record(item: string | number) {
    this.sent.push(item);
    if (!this.failNext) return;
    this.failNext = false;
    throw new Error("radio trouble");
  }
  setTargetPower = (watts: number) => this.record(Math.round(watts));
  setGradient = (percent: number) => this.record(`gradient ${percent}`);
  setResistance = (percent: number) => this.record(`resistance ${percent}`);
  release = () => this.record("release");
  disconnect = () => this.record("disconnect");
  onReading = (cb: (r: TrainerReading) => void) => ((this.sendReading = cb), () => {});
  onStateChange = (cb: (s: ConnectionState) => void) => ((this.sendState = cb), () => {});
}

let trainer: FakeTrainer;
let load: LoadControl;
let events: LoadEvent[];

/** Pedals for a while, with 4 readings a second. */
async function ride(seconds: number, values: Pick<TrainerReading, "powerW" | "cadenceRpm" | "speedKmh"> | "nothing") {
  for (let i = 0; i < seconds * 4; i++) {
    await vi.advanceTimersByTimeAsync(250);
    if (values !== "nothing") trainer.sendReading({ timestamp: Date.now(), ...values });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  trainer = new FakeTrainer();
  load = new LoadControl(trainer);
  events = [];
  load.onEvent((e) => events.push(e));
});
afterEach(() => vi.useRealTimers());

const steady = { powerW: 150, cadenceRpm: 85 };

describe("gradual changes", () => {
  test("target power rises over 3 seconds, then changes from where it is", async () => {
    load.setTargetPower(120);
    await ride(5, steady);
    expect(trainer.sent).toEqual([20, 40, 60, 80, 100, 120]);
    trainer.sent = [];
    load.setTargetPower(60);
    await ride(5, steady);
    expect(trainer.sent).toEqual([110, 100, 90, 80, 70, 60]);
  });

  test("dragging a slider cannot make it rise faster", async () => {
    for (let i = 0; i < 100; i++) load.setTargetPower(300);
    await ride(0.5, steady);
    expect(trainer.sent).toEqual([50]);
  });

  test("target power is limited to 400 W", async () => {
    load.setTargetPower(2000);
    await ride(4, steady);
    expect(trainer.sent.at(-1)).toBe(400);
  });

  test("another load, a release, a disconnect or a lost connection stops the change", async () => {
    const stops: [() => unknown, (string | number)[]][] = [
      [() => load.setGradient(2), ["gradient 2"]],
      [() => load.setResistance(5), ["resistance 5"]],
      [() => load.release(), ["release"]],
      [() => load.disconnect(), ["disconnect"]],
      [() => trainer.sendState("disconnected"), []],
    ];
    for (const [stop, expected] of stops) {
      load.setTargetPower(120);
      await ride(1, steady);
      trainer.sent = [];
      stop();
      await ride(10, "nothing");
      expect(trainer.sent).toEqual(expected);
    }
    expect(events).toEqual([]);
  });
});

describe("automatic release", () => {
  beforeEach(async () => {
    load.setTargetPower(150);
    await ride(5, steady);
    trainer.sent = [];
  });
  const released = (reason: string) => {
    expect(events).toEqual([{ type: "released", reason }]);
    expect(trainer.sent).toEqual(["release"]);
  };
  const notReleased = () => {
    expect(events).toEqual([]);
    expect(trainer.sent).toEqual([]);
  };

  test("when cadence stays below 40 rpm for 3 seconds, even at full power", async () => {
    await ride(3, { powerW: 150, cadenceRpm: 39 });
    notReleased();
    await ride(0.25, { powerW: 150, cadenceRpm: 39 });
    released("low-cadence");
  });

  test("when the rider stops", async () => {
    await ride(4, { powerW: 0, cadenceRpm: 0 });
    released("low-cadence");
  });

  test("not when cadence dips briefly", async () => {
    for (let i = 0; i < 5; i++) {
      await ride(2, { powerW: 150, cadenceRpm: 30 });
      await ride(1, steady);
    }
    notReleased();
  });

  test("not when cadence is missing, stuck at 0 or impossibly high while power is fine", async () => {
    await ride(10, { powerW: 150 });
    await ride(10, { powerW: 150, cadenceRpm: 0 });
    await ride(10, { powerW: 150, cadenceRpm: 240 });
    notReleased();
  });

  test("without cadence, when power stays below half the target for 5 seconds", async () => {
    await ride(5, { powerW: 74 });
    notReleased();
    await ride(0.25, { powerW: 74 });
    released("low-power");
  });

  test("when all data stops for 5 seconds, but not after a short gap", async () => {
    await ride(4, "nothing");
    await ride(1, steady);
    notReleased();
    await ride(6, "nothing");
    released("no-data");
  });

  test("when only speed still arrives", async () => {
    await ride(6, { speedKmh: 20 });
    released("no-data");
  });

  test("does not apply to gradient or resistance", async () => {
    load.setGradient(3);
    await ride(10, { powerW: 0, cadenceRpm: 0 });
    load.setResistance(5);
    await ride(10, "nothing");
    expect(trainer.sent).toEqual(["gradient 3", "resistance 5"]);
    expect(events).toEqual([]);
  });

  test("a failed release is reported", async () => {
    trainer.failNext = true;
    load.release();
    await ride(1, steady);
    expect(events).toMatchObject([{ type: "release-failed" }]);
  });
});
