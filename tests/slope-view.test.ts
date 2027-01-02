// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { slopeView } from "../src/render/slope-view.ts";

test("the camera goes further back and zooms in on a climb, and goes up and looks down on a descent", () => {
  const [flat, up, steep, down] = [0, 5, 12, -8].map(slopeView) as [ReturnType<typeof slopeView>, ReturnType<typeof slopeView>, ReturnType<typeof slopeView>, ReturnType<typeof slopeView>];
  expect(up.behindM).toBeGreaterThan(flat.behindM);
  expect(steep.behindM).toBeGreaterThan(up.behindM);
  expect(steep.wide).toBeLessThan(up.wide);
  expect(down.aboveM).toBeGreaterThan(flat.aboveM);
  expect(down.follows).toBeGreaterThan(flat.follows);
});

test("the view does not jump between a climb and a descent, and stays the same beyond the steepest slopes", () => {
  const [before, after] = [slopeView(-0.01), slopeView(0.01)];
  for (const key of ["behindM", "aboveM", "aside", "follows"] as const) expect(Math.abs(before[key] - after[key])).toBeLessThan(0.03);
  expect(slopeView(25)).toEqual(slopeView(14));
  expect(slopeView(-25)).toEqual(slopeView(-10));
});
