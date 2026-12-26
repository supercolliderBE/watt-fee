// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, expect, test } from "vitest";
import type { LoadEvent } from "../src/core/load-control.ts";
import { HillControl } from "../src/core/ride/hill-control.ts";

let sent: (number | "release")[];
let fail: (event: LoadEvent) => void;
let hills: HillControl;
let now: number;

/** Rides on a road for some seconds, at 60 frames a second. */
const ride = (roadPercent: number, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) hills.update(roadPercent, (now += 1000 / 60));
};

beforeEach(() => {
  sent = [];
  now = 0;
  hills = new HillControl({
    setGradient: (percent) => void sent.push(percent),
    release: () => void sent.push("release"),
    onEvent: (cb) => ((fail = cb), () => {}),
  });
  hills.feel = 1;
});

test("goes to the road's gradient gradually, and then sends nothing more", () => {
  ride(5, 10);
  expect(sent).toEqual([2, 4, 5]);
  ride(-3, 10);
  expect(sent.slice(3)).toEqual([3, 1, -1, -3]);
});

test("sends at most once a second on a road that keeps changing", () => {
  for (let i = 0; i < 600; i++) hills.update(Math.sin(i / 60) * 5, (now += 1000 / 60));
  expect(sent.length).toBeGreaterThan(5);
  expect(sent.length).toBeLessThanOrEqual(10);
});

test("hill feel makes hills lighter, and can change during a hill", () => {
  hills.feel = 0.5;
  ride(8, 5);
  expect(sent.at(-1)).toBe(4);
  hills.feel = 0;
  ride(8, 5);
  expect(sent.at(-1)).toBe(0);
});

test("stays within the safety limits", () => {
  ride(40, 20);
  expect(sent.at(-1)).toBe(15);
  ride(-40, 30);
  expect(sent.at(-1)).toBe(-10);
});

test("Release holds until the rider turns the hills on again, which starts easy", () => {
  ride(6, 5);
  hills.release();
  sent = [];
  ride(6, 10);
  expect(sent).toEqual([]);
  hills.resume();
  ride(6, 5);
  expect(sent).toEqual([2, 4, 6]);
});

test("after a lost connection it starts easy again, and stays released if it was", () => {
  ride(6, 5);
  sent = [];
  hills.startEasy();
  ride(6, 5);
  expect(sent).toEqual([2, 4, 6]);
  hills.release();
  hills.startEasy();
  sent = [];
  ride(6, 5);
  expect(sent).toEqual([]);
});

test("repeats a command that failed", () => {
  ride(2, 5);
  expect(sent).toEqual([2]);
  fail({ type: "not-set", error: new Error("radio trouble") });
  ride(2, 5);
  expect(sent).toEqual([2, 2]);
});
