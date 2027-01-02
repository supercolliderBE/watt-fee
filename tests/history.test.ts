// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { readFitRide, writeFitRide } from "../src/adapters/files/fit-ride.ts";
import { bestPower, bestTimes, factsOf, routeTime, weeksOf } from "../src/core/ride/history.ts";
import { type RideSample, type SavedRide, summaryOf } from "../src/core/ride/ride-recorder.ts";
import { recordsOf } from "../src/ui/history.ts";

const START = new Date(2027, 0, 6, 18).getTime() / 1000; // a Wednesday
const samples = (powers: (number | undefined)[], speed = 10, startS = START): RideSample[] => powers.map((powerW, i) => ({ timeS: startS + i, distanceM: i * speed, speedMps: speed, heightM: 100, powerW }));
const ride = (id: string, of: RideSample[], routeName = "Hill"): SavedRide => ({ id, routeName, isPretend: false, summary: summaryOf(of), fit: writeFitRide(of) });
const facts = (id: string, of: RideSample[], lengthM = 100) => factsOf(ride(id, of), of, lengthM);

test("a ride can be read back from its own file", () => {
  const of = samples([200, undefined, 250]);
  const back = readFitRide(writeFitRide(of));
  expect(back.map(({ timeS, distanceM, powerW }) => [timeS, distanceM, powerW])).toEqual(of.map(({ timeS, distanceM, powerW }) => [timeS, distanceM, powerW]));
  expect(readFitRide(writeFitRide(of).subarray(0, 60))).toEqual([]);
  expect(readFitRide(new Uint8Array())).toEqual([]);
});

test("the best power is that of the best seconds in a row, and a stop ends them", () => {
  expect(bestPower(samples([100, 300, 300, 100]), 2)).toBe(300);
  expect(bestPower(samples([100, 300]), 5)).toBeUndefined();
  expect(bestPower(samples([undefined, undefined, undefined]), 2)).toBeUndefined();
  const stopped = [...samples([300, 300]), ...samples([300, 300], 10, START + 60)];
  expect(bestPower(stopped, 2)).toBe(300);
  expect(bestPower(stopped, 3)).toBeUndefined();
});

test("the time on a route ends at its finish, and does not count stops", () => {
  const of = [...samples([1, 1, 1]), ...samples([1, 1, 1, 1], 10, START + 100).map((one) => ({ ...one, distanceM: one.distanceM + 30 }))];
  expect(routeTime(of, 50)).toBe(4);
  expect(routeTime(of, 61)).toBe(5);
  expect(routeTime(of, 500)).toBeUndefined();
});

test("weeks begin on Monday, and a week without a ride is there too", () => {
  const at = (day: number) => ride(String(day), samples([1, 1, 1], 10, new Date(2027, 0, day, 23, 30).getTime() / 1000));
  const weeks = weeksOf([at(10), at(4), at(3), at(6)], new Date(2027, 0, 17, 12), 4); // the 4th and the 11th are Mondays
  expect(weeks.map(({ rides }) => rides)).toEqual([0, 3, 1, 0]);
  expect(weeks[1]!.distanceM).toBe(60);
  expect(weeks[1]!.monday.getDate()).toBe(4);
});

test("a ride tells what was better than ever before", () => {
  const slow = facts("a", samples(Array(21).fill(200), 5));
  const fast = facts("b", samples(Array(21).fill(250), 10, START + 1000));
  expect(recordsOf(slow, [slow, fast])[0]).toContain("first time to the finish here: 0:20");
  const records = recordsOf(fast, [slow, fast]).join(" ");
  expect(records).toContain("best time on this route: 0:10. Before, it was 0:20");
  expect(records).toContain("250 W for 5 seconds");
  expect(records).not.toContain("minute");
  expect(bestTimes([slow, fast])).toMatchObject([{ routeName: "Hill", timeS: 10, times: 2, ride: { id: "b" } }]);
});
