// SPDX-License-Identifier: AGPL-3.0-or-later
import { Vector3 } from "three";
import { expect, test } from "vitest";
import { RiderModel } from "../src/render/rider-model.ts";

/** How far parts go from side to side in a few pedal strokes, in cm. */
function sideways(moves: { speedMps: number; powerW: number; cadenceRpm: number }) {
  const rider = new RiderModel(400);
  const [overSaddle, neck]: [number[], number[]] = [[], []];
  for (let i = 0; i < 1000; i++) {
    rider.move({ ...moves, turnedM: i / 10, gradientPercent: 0, bend: 0 }, 0.01);
    if (i < 600) continue; // until the rider has the right posture
    rider.group.updateMatrixWorld(true);
    overSaddle.push(rider["pelvis"].position.z - new Vector3(-0.2, 0.92, 0).applyEuler(rider["bike"].rotation).z);
    neck.push(rider["head"].getWorldPosition(new Vector3()).z);
  }
  const range = (values: number[]) => 100 * (Math.max(...values) - Math.min(...values));
  return { overSaddle: range(overSaddle), neck: range(neck) };
}

test("a seated rider stays on the saddle", () => {
  const { overSaddle, neck } = sideways({ speedMps: 9, powerW: 250, cadenceRpm: 88 });
  expect(overSaddle).toBeLessThan(0.5);
  expect(neck).toBeLessThan(2);
});

test("in a sprint the bike goes from side to side, and the rider hardly does", () => {
  const { overSaddle, neck } = sideways({ speedMps: 14, powerW: 700, cadenceRpm: 105 });
  expect(overSaddle).toBeGreaterThan(15);
  expect(neck).toBeLessThan(4);
});
