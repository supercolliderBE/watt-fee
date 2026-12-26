// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { Motion } from "../src/core/physics/motion.ts";

/** The speed in km/h after riding for a while. */
function speedAfter(seconds: number, powerW: number, gradientPercent: number, massKg = 83): number {
  const motion = new Motion(massKg);
  motion.advance(seconds, powerW, gradientPercent);
  return motion.speedMps * 3.6;
}
const steadySpeed = (powerW: number, gradientPercent: number, massKg?: number) => speedAfter(600, powerW, gradientPercent, massKg);

describe("steady speed", () => {
  test("reference in SPEC.md: 200 W with 83 kg is about 34 km/h on the flat, and 10 km/h at 8 %", () => {
    expect(steadySpeed(200, 0)).toBeCloseTo(33.9, 1);
    expect(steadySpeed(200, 8)).toBeCloseTo(10.0, 1);
  });

  test("power in equals power lost to the hill, tyres and air", () => {
    for (const [power, gradient] of [[100, 0], [250, 3], [400, 15], [30, 15], [150, -2]] as const) {
      const v = steadySpeed(power, gradient) / 3.6;
      const slope = Math.atan(gradient / 100);
      const lost = v * (83 * 9.80665 * (Math.sin(slope) + 0.004 * Math.cos(slope)) + 0.5 * 1.225 * 0.32 * v ** 2);
      expect(Math.abs(lost / (power * 0.97) - 1)).toBeLessThan(0.05);
    }
  });

  test("weight matters a lot uphill, and little on the flat", () => {
    expect(steadySpeed(200, 8, 103) / steadySpeed(200, 8, 83)).toBeLessThan(0.85);
    expect(steadySpeed(200, 0, 103) / steadySpeed(200, 0, 83)).toBeGreaterThan(0.97);
  });
});

describe("changes in speed", () => {
  test("builds up gradually from a standstill", () => {
    const speeds = [1, 5, 15, 60].map((seconds) => speedAfter(seconds, 200, 0));
    expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
    expect(speeds[0]).toBeLessThan(10);
    expect(speeds[3]).toBeGreaterThan(33);
  });

  test("without power: rolls to a stop on the flat, stops uphill, and never goes backwards", () => {
    const motion = new Motion(83);
    motion.advance(120, 200, 0);
    motion.advance(10, 0, 0);
    expect(motion.speedMps).toBeGreaterThan(5); // still rolling
    motion.advance(600, 0, 0);
    expect(motion.speedMps).toBe(0);
    const { distanceM } = motion;
    motion.advance(60, 0, 10);
    expect(motion).toMatchObject({ speedMps: 0, distanceM });
  });

  test("rolls downhill without power, up to a steady speed", () => {
    expect(steadySpeed(0, -5)).toBeGreaterThan(40);
    expect(steadySpeed(0, -10)).toBeLessThan(80);
  });

  test("negative power counts as none", () => expect(steadySpeed(-50, 0)).toBe(0));
});

test("the result does not depend on how often it is updated", () => {
  const results = [1 / 144, 1 / 60, 0.25, 2, 30].map((frame) => {
    const motion = new Motion(83);
    for (let i = 0; i < Math.round(120 / frame); i++) {
      const at = i * frame;
      motion.advance(frame, at < 60 ? 200 : 120, at < 60 ? 2 : -1);
    }
    return motion;
  });
  for (const { speedMps, distanceM } of results) {
    expect(Math.abs(speedMps - results[0]!.speedMps)).toBeLessThan(0.01);
    expect(Math.abs(distanceM - results[0]!.distanceM)).toBeLessThan(0.5);
  }
});

test("distance is speed times time", () => {
  const motion = new Motion(83);
  motion.advance(600, 200, 0);
  const before = motion.distanceM;
  motion.advance(3600, 200, 0);
  expect((motion.distanceM - before) / 1000).toBeCloseTo(motion.speedMps * 3.6, 1);
});
