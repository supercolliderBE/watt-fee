// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SimulatedTrainer } from "../src/adapters/devices/simulated-trainer.ts";
import { parseCommand } from "../src/app/sim-command.ts";
import type { TrainerReading } from "../src/core/trainer.ts";

describe("simulated trainer", () => {
  let trainer: SimulatedTrainer;
  let latest: TrainerReading | undefined;

  beforeEach(async () => {
    vi.useFakeTimers();
    latest = undefined;
    trainer = new SimulatedTrainer(() => 0.5); // 0.5 means no random variation
    trainer.onReading((r) => (latest = r));
    await trainer.connect();
    vi.advanceTimersByTime(10_000);
  });
  afterEach(() => vi.useRealTimers());

  test("starts at an easy load", () => {
    expect(latest).toMatchObject({ powerW: 150, cadenceRpm: 85 });
  });

  test("a hill gradually takes more power and lowers cadence", async () => {
    await trainer.setGradient(5);
    vi.advanceTimersByTime(250);
    expect(latest!.powerW).toBeGreaterThan(150);
    expect(latest!.powerW).toBeLessThan(200);
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(250);
    expect(latest!.cadenceRpm).toBeLessThan(85);
  });

  test("target power is reached, and release returns to an easy load", async () => {
    await trainer.setTargetPower(200);
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(200);
    await trainer.release();
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(150);
  });

  test("the rider can push harder, pedal faster, and stop", () => {
    trainer.changeRiderPower(50);
    trainer.changeRiderCadence(5);
    vi.advanceTimersByTime(10_000);
    expect(latest).toMatchObject({ powerW: 200, cadenceRpm: 90 });
    trainer.changeRiderCadence(-200);
    vi.advanceTimersByTime(10_000);
    expect(latest).toMatchObject({ powerW: 0, cadenceRpm: 0 });
  });

  test("what the rider chooses is what the rider does, also on a hill, and starts from what is shown", async () => {
    await trainer.setGradient(-6); // the pretend rider does 30 W here by itself
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(30);
    trainer.changeRiderPower(10);
    vi.advanceTimersByTime(3000);
    expect(latest!.powerW).toBe(40);
    await trainer.setGradient(8);
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(40);
    expect(trainer.chosen.powerW).toBe(40);
  });

  test("a held power cannot be changed, and nothing is kept for later", async () => {
    await trainer.setTargetPower(200);
    expect(trainer.isHolding).toBe(true);
    for (let i = 0; i < 20; i++) trainer.changeRiderPower(10);
    trainer.changeRiderCadence(10);
    vi.advanceTimersByTime(10_000);
    expect(latest).toMatchObject({ powerW: 200, cadenceRpm: 95 });
    await trainer.release();
    vi.advanceTimersByTime(10_000);
    expect(latest!.powerW).toBe(150);
  });

  test("below 40 rpm the rider stops, and pushing goes on from the power of before", () => {
    for (let i = 0; i < 10; i++) trainer.changeRiderCadence(-5);
    expect(trainer.chosen).toEqual({ powerW: 0, cadenceRpm: 0 });
    trainer.changeRiderPower(10);
    expect(trainer.chosen).toEqual({ powerW: 160, cadenceRpm: 85 });
  });

  test("random variation is slight", async () => {
    const varied = new SimulatedTrainer(() => 1);
    varied.onReading((r) => (latest = r));
    await varied.connect();
    vi.advanceTimersByTime(10_000);
    expect(latest).toMatchObject({ powerW: 153, cadenceRpm: 86 });
  });

  test("after disconnecting, readings stop and commands fail", async () => {
    await trainer.disconnect();
    latest = undefined;
    vi.advanceTimersByTime(1000);
    expect(latest).toBeUndefined();
    await expect(trainer.setGradient(1)).rejects.toThrow("not connected");
  });
});

describe("typed commands", () => {
  test("gradient, target power, release and quit", () => {
    expect(parseCommand("g 5")).toEqual({ type: "gradient", value: 5 });
    expect(parseCommand(" G-2,5 ")).toEqual({ type: "gradient", value: -2.5 });
    expect(parseCommand("p 200")).toEqual({ type: "power", value: 200 });
    expect(parseCommand("r")).toEqual({ type: "release" });
    expect(parseCommand("q")).toEqual({ type: "quit" });
  });

  test("mistakes and values outside the safety limits are refused", () => {
    for (const text of ["g", "hello", "p 2x", "g 16", "g -11", "p 401", "p -1"]) {
      expect(parseCommand(text).type, text).toBe("error");
    }
  });
});
