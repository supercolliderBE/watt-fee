// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { birdSong } from "../src/adapters/sound/bird-song.ts";
import type { Cover } from "../src/core/route/location.ts";
import { rideSounds } from "../src/core/ride/ride-sounds.ts";
import { gravelSound } from "../src/adapters/sound/gravel.ts";
import type { Surface } from "../src/core/route/surface.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { randomNumbers } from "../src/world/random.ts";

const listen = (speedMps: number, cadenceRpm: number | undefined = 85, powerW: number | undefined = 200) => rideSounds({ speedMps, cadenceRpm, powerW, birds: 1, surface: "tarmac" });

test("tyres and wind are louder at speed, and silent when the rider stands still", () => {
  const [still, slow, fast] = [listen(0), listen(4), listen(15)];
  expect([still.tyres, still.wind, still.freewheelTurns]).toEqual([0, 0, 0]);
  expect(slow.tyres).toBeGreaterThan(0);
  expect(slow.wind).toBe(0);
  expect(fast.tyres).toBeGreaterThan(slow.tyres);
  expect(fast.wind).toBeGreaterThan(0.3);
});

test("cobbles rumble and gravel crackles, only while the rider moves", () => {
  const on = (surface: Surface, speedMps: number) => rideSounds({ speedMps, cadenceRpm: 85, powerW: 200, birds: 1, surface });
  expect([on("tarmac", 8).cobbles, on("tarmac", 8).gravel, on("cobbles", 0).cobbles, on("cobbles", 8).gravel]).toEqual([0, 0, 0, 0]);
  expect(on("cobbles", 8).cobbles).toBeGreaterThan(0.3);
  expect(on("gravel", 8).gravel).toBeGreaterThan(0.3);
});

test("the freewheel ticks only while the bike rolls and the rider does not pedal", () => {
  expect(listen(10).freewheelTurns).toBe(0);
  expect(listen(10, 0, 0).freewheelTurns).toBeCloseTo(4.8, 1);
  expect(listen(0, 0, 0).freewheelTurns).toBe(0);
  // Without a cadence sensor, power shows that the rider pedals.
  const unknown = { speedMps: 10, cadenceRpm: undefined, birds: 1, surface: "tarmac" as const };
  expect(rideSounds({ ...unknown, powerW: 200 }).freewheelTurns).toBe(0);
  expect(rideSounds({ ...unknown, powerW: undefined }).freewheelTurns).toBeGreaterThan(0);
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

test("gravel is separate stones, not a hiss, and repeats without a click", () => {
  const sound = gravelSound(24000, 2, randomNumbers(3));
  const power = (from: number, to: number) => sound.slice(from, to).reduce((sum, value) => sum + value ** 2, 0) / (to - from);
  const loudest = sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  expect(loudest / Math.sqrt(power(0, sound.length))).toBeGreaterThan(5); // a hiss stays below about 4
  expect(loudest).toBeLessThan(2);
  expect(Math.abs(sound[0]! - sound.at(-1)!)).toBeLessThan(0.1);
});
