// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { birdSong } from "../src/adapters/sound/bird-song.ts";
import type { Cover } from "../src/core/route/location.ts";
import { RideSoundChoice } from "../src/core/ride/ride-sounds.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { randomNumbers } from "../src/world/random.ts";

const STEP_S = 0.1;
/** Rides for some seconds, and returns the last sounds and how often the gear changed. */
function listen(choice: RideSoundChoice, seconds: number, speedAt: (s: number) => number, cadenceRpm: number | undefined = 85, powerW: number | undefined = 200) {
  let changes = 0;
  let last = choice.next({ speedMps: speedAt(0), powerW, cadenceRpm, birds: 1 }, STEP_S);
  for (let s = STEP_S; s < seconds; s += STEP_S) {
    last = choice.next({ speedMps: speedAt(s), powerW, cadenceRpm, birds: 1 }, STEP_S);
    if (last.changesGear) changes++;
  }
  return { ...last, changes };
}

test("tyres and wind are louder at speed, and silent when the rider stands still", () => {
  const [still, slow, fast] = [0, 4, 15].map((speed) => listen(new RideSoundChoice(), 1, () => speed));
  expect([still!.tyres, still!.wind, still!.freewheelTurns]).toEqual([0, 0, 0]);
  expect(slow!.tyres).toBeGreaterThan(0);
  expect(slow!.wind).toBe(0);
  expect(fast!.tyres).toBeGreaterThan(slow!.tyres);
  expect(fast!.wind).toBeGreaterThan(0.3);
});

test("the freewheel ticks only while the bike rolls and the rider does not pedal", () => {
  expect(listen(new RideSoundChoice(), 1, () => 10).freewheelTurns).toBe(0);
  expect(listen(new RideSoundChoice(), 1, () => 10, 0, 0).freewheelTurns).toBeCloseTo(4.8, 1);
  expect(listen(new RideSoundChoice(), 1, () => 0, 0, 0).freewheelTurns).toBe(0);
  // Without a cadence sensor, power shows that the rider pedals.
  const choice = new RideSoundChoice();
  expect(choice.next({ speedMps: 10, powerW: 200, cadenceRpm: undefined, birds: 1 }, STEP_S).freewheelTurns).toBe(0);
  expect(choice.next({ speedMps: 10, powerW: undefined, cadenceRpm: undefined, birds: 1 }, STEP_S).freewheelTurns).toBeGreaterThan(0);
});

test("the gear changes when the speed does, but not at a steady speed or for a small wobble", () => {
  expect(listen(new RideSoundChoice(), 60, () => 8).changes).toBe(0);
  expect(listen(new RideSoundChoice(), 60, (s) => 8 + 0.3 * Math.sin(s)).changes).toBeLessThanOrEqual(1);
  // From flat road to a climb, in 30 seconds.
  const { changes } = listen(new RideSoundChoice(), 30, (s) => 9 - s / 5);
  expect(changes).toBeGreaterThanOrEqual(5);
  expect(changes).toBeLessThanOrEqual(15);
  expect(listen(new RideSoundChoice(), 30, (s) => 9 - s / 5, 0, 0).changes).toBe(0);
});

test("birds sing most near woods, less in towns and high mountains", () => {
  const road = new Road([[0, 0, 0], [500, 0, 0], [1000, 0, 0]], false);
  const location = { latitude: 46, longitude: 8, middleLatitude: 46 };
  const birds = (cover: Cover, heightM = 500) => {
    const high = new Road(road.samples.map(({ east, north }) => [east, north, heightM]), false);
    return new World(high, 1, new Ground({ heightAt: () => heightM }, location, { coverAt: () => cover })).birdsAt(500);
  };
  expect(birds("trees")).toBe(1);
  expect(birds("grass")).toBeLessThan(birds("trees"));
  expect(birds("buildings")).toBeLessThan(birds("grass"));
  expect(birds("bare", 2700)).toBeLessThan(0.15);
  expect(new World(road, 1).birdsAt(500)).toBeGreaterThan(0.3);
});

test("bird songs are short, and can be heard by people", () => {
  const random = randomNumbers(5);
  for (let i = 0; i < 300; i++) {
    const notes = birdSong(random);
    expect(notes.length).toBeGreaterThan(1);
    for (const { atS, lengthS, fromHz, toHz } of notes) {
      expect(atS + lengthS).toBeLessThan(7);
      for (const hz of [fromHz, toHz]) expect(hz > 400 && hz < 8000, String(hz)).toBe(true);
    }
  }
});
