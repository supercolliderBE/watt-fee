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

test("in a fast bend the rider is low and off the saddle, with the outer foot down and the bike leaning in most", () => {
  for (const side of [1, -1]) { // to the left, and to the right
    const rider = new RiderModel(400);
    const ride = (bend: number, steps: number) => { for (let i = 0; i < steps; i++) rider.move({ turnedM: i / 10, speedMps: 11, powerW: 250, cadenceRpm: 90, gradientPercent: 0, bend }, 0.01); };
    const place = (name: "pelvis" | "head") => rider[name].getWorldPosition(new Vector3());
    ride(0, 400);
    rider.group.updateMatrixWorld(true);
    const [hipsM, headM] = [place("pelvis").y, place("head").y];
    ride(side / 32, 400);
    rider.group.updateMatrixWorld(true);
    expect(rider.group.rotation.x * side).toBeLessThan(-0.3);
    expect(rider["bike"].rotation.x * side).toBeLessThan(-0.05);
    expect(place("head").y).toBeLessThan(headM - 0.05);
    expect(rider["pelvis"].position.y).toBeGreaterThan(hipsM + 0.03); // seen from the bike, which leans
    const [right, left] = [1, -1].map((one) => rider["legs"].find((leg) => leg.side === one)!.foot.position.y) as [number, number];
    expect((left - right) * side).toBeGreaterThan(0.3);
    // No part of a leg is longer than it can be.
    for (const { thigh, shin } of rider["legs"]) expect(thigh.position.distanceTo(shin.position)).toBeLessThan(0.42);
  }
});
