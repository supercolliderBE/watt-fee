// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { CadenceFilter, CrankCadence } from "../src/core/cadence.ts";
import { crankFromCadenceService, crankFromPowerService, wheelFromCadenceService } from "../src/protocol/crank.ts";

const fromHex = (hex: string) => Uint8Array.from(hex.split(" "), (b) => parseInt(b, 16));

describe("crank data, from the owner's Neo 2T", () => {
  test("cadence service", () => {
    expect(crankFromCadenceService(fromHex("03 54 95 00 00 C2 DD D8 42 50 48"))).toEqual({ revolutions: 0x42d8, time: 0x4850 });
    expect(crankFromCadenceService(fromHex("01 5A 95 00 00 0A E9"))).toBeUndefined();
    expect(wheelFromCadenceService(fromHex("01 5A 95 00 00 0A E9"))).toEqual({ revolutions: 0x955a, time: 0xe90a });
    expect(wheelFromCadenceService(fromHex("02 01 00 00 04"))).toBeUndefined();
    expect(wheelFromCadenceService(fromHex("01 5A 95 00"))).toBeUndefined();
  });

  test("power service", () => {
    expect(crankFromPowerService(fromHex("30 00 16 00 54 95 00 00 02 BC D8 42 50 48"))).toEqual({ revolutions: 0x42d8, time: 0x4850 });
    expect(crankFromPowerService(fromHex("10 00 1B 00 51 95 00 00 AB B1"))).toBeUndefined();
  });

  test("power service with pedal balance and torque, from other devices", () => {
    expect(crankFromPowerService(fromHex("25 00 16 00 64 01 02 05 00 00 04"))).toEqual({ revolutions: 5, time: 1024 });
  });

  test("cut-off data is ignored", () => {
    expect(crankFromCadenceService(fromHex("03 54 95"))).toBeUndefined();
    expect(crankFromPowerService(fromHex("30 00 16 00 54"))).toBeUndefined();
    expect(crankFromCadenceService(new Uint8Array())).toBeUndefined();
    expect(crankFromPowerService(new Uint8Array())).toBeUndefined();
  });
});

describe("cadence from crank revolutions", () => {
  test("gives 64 rpm for the owner's ride, also when two revolutions arrive together", () => {
    const cadence = new CrankCadence();
    expect(cadence.update({ revolutions: 0x42d7, time: 0x4490 }, 0)).toBeUndefined();
    expect(cadence.update({ revolutions: 0x42d8, time: 0x4850 }, 1000)).toBe(64);
    expect(cadence.update(undefined, 1500)).toBe(64);
    expect(cadence.update({ revolutions: 0x42da, time: 0x4fd0 }, 2000)).toBe(64);
  });

  test("copes with both counters wrapping round", () => {
    const cadence = new CrankCadence();
    cadence.update({ revolutions: 65535, time: 65024 }, 0);
    expect(cadence.update({ revolutions: 0, time: 512 }, 1000)).toBe(60);
  });

  test("becomes 0 after 3 seconds without a revolution, and recovers", () => {
    const cadence = new CrankCadence();
    cadence.update({ revolutions: 1, time: 0 }, 0);
    cadence.update({ revolutions: 2, time: 1024 }, 1000);
    expect(cadence.update({ revolutions: 2, time: 1024 }, 4000)).toBe(60);
    expect(cadence.update({ revolutions: 2, time: 1024 }, 4001)).toBe(0);
    expect(cadence.update({ revolutions: 3, time: 10240 }, 10_000)).toBe(0);
    expect(cadence.update({ revolutions: 4, time: 11264 }, 11_000)).toBe(60);
  });
});

describe("cadence filter", () => {
  const run = (...values: (number | undefined)[]) => {
    const filter = new CadenceFilter();
    return values.map((v) => filter.accept(v));
  };

  test("leaves out impossible values and short spikes", () => {
    expect(run(80, 240, 81, 150, 82, 20, 83)).toEqual([80, undefined, 81, undefined, 82, undefined, 83]);
  });

  test("believes a jump that lasts", () => {
    expect(run(60, 110, 110, 110, 111)).toEqual([60, undefined, undefined, 110, 111]);
  });

  test("starting and stopping are not jumps", () => {
    expect(run(0, 70, 0, 70)).toEqual([0, 70, 0, 70]);
  });
});
