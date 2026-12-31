// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { between } from "../src/core/route/route.ts";

const RADIUS_M = 8; // a hairpin
const on = (angle: number) => ({
  east: RADIUS_M * Math.sin(angle), north: RADIUS_M * (1 - Math.cos(angle)), height: 10 * angle, heading: angle, gradientPercent: 5,
});

test("between two places in a bend, the road is round and not straight", () => {
  const [a, b] = [on(0), on(0.6)];
  for (const part of [0, 0.25, 0.5, 0.75, 1]) {
    const { east, north, height, heading } = between(a, b, part);
    expect(Math.hypot(east, north - RADIUS_M)).toBeCloseTo(RADIUS_M, 1);
    expect(heading).toBeCloseTo(0.6 * part);
    expect(height).toBeCloseTo(6 * part);
  }
});
