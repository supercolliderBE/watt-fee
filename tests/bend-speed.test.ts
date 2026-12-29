// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BendSpeed } from "../src/core/ride/bend-speed.ts";
import { Ride } from "../src/core/ride/ride.ts";
import { Road, type Route } from "../src/core/route/route.ts";

const RADIUS_M = 25;
type Points = Route["segments"][number]["points"];
/** A kilometre straight ahead, a bend back, and a kilometre straight again, all going down by `percent`. */
const hairpin = (percent: number): Points => {
  const flat: [number, number][] = [];
  for (let at = 0; at <= 1000; at += 50) flat.push([at, 0]);
  for (let angle = 15; angle < 180; angle += 15) flat.push([1000 + RADIUS_M * Math.sin((angle * Math.PI) / 180), RADIUS_M * (1 - Math.cos((angle * Math.PI) / 180))]);
  for (let at = 1000; at >= 0; at -= 50) flat.push([at, 2 * RADIUS_M]);
  let height = 1000;
  return flat.map(([east, north], i) => {
    const before = flat[i - 1] ?? flat[0]!;
    height -= (Math.hypot(east - before[0], north - before[1]) * percent) / 100;
    return [east, north, height];
  });
};

test("a straight road has no limit, and a bend does, in both directions", () => {
  const speeds = new BendSpeed(new Road(hairpin(0), false));
  for (const isBack of [false, true]) {
    expect(speeds.at(500, isBack)).toBeGreaterThan(35);
    expect(speeds.at(1040, isBack) * 3.6).toBeGreaterThan(30);
    expect(speeds.at(1040, isBack) * 3.6).toBeLessThan(42);
  }
  // Slower before the bend than after it, as the rider meets it.
  expect(speeds.at(960, false)).toBeLessThan(speeds.at(960, true));
});

test("a rider goes fast down a hill, brakes in time for the bend and speeds up again", () => {
  const ride = new Ride({ id: "r", name: "Down", seed: 1, segments: [{ id: "s", points: hairpin(7), isLoop: false }] } as unknown as Route, [{ id: "me", massKg: 85 }]);
  const rider = ride.riders[0]!;
  let [before, inBend, after, hardest] = [0, Infinity, 0, 0];
  while (!ride.isFinished) {
    const old = rider.speedMps;
    ride.advance(0.1);
    if (ride.isFinished) break;
    hardest = Math.max(hardest, (old - rider.speedMps) / 0.1);
    if (rider.riddenM < 950) before = Math.max(before, rider.speedMps * 3.6);
    else if (rider.riddenM < 1078) inBend = Math.min(inBend, rider.speedMps * 3.6);
    else after = Math.max(after, rider.speedMps * 3.6);
  }
  expect(before).toBeGreaterThan(55);
  expect(inBend).toBeGreaterThan(28);
  expect(inBend).toBeLessThan(42);
  expect(after).toBeGreaterThan(55);
  expect(hardest).toBeLessThan(2.6);
});
