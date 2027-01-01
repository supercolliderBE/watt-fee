// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { birdSong } from "../src/adapters/sound/bird-song.ts";
import type { Cover } from "../src/core/route/location.ts";
import { rideSounds, SILENCE } from "../src/core/ride/ride-sounds.ts";
import { nextPiece, type Piece } from "../src/adapters/sound/surface-sound.ts";
import type { Surface } from "../src/core/route/surface.ts";
import { Road } from "../src/core/route/route.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { randomNumbers } from "../src/world/random.ts";

const listen = (speedMps: number, cadenceRpm: number | undefined = 85, powerW: number | undefined = 200) => rideSounds({ speedMps, cadenceRpm, powerW, place: SILENCE, surface: "tarmac" });

test("tyres and wind are louder at speed, and silent when the rider stands still", () => {
  const [still, slow, fast] = [listen(0), listen(4), listen(15)];
  expect([still.tarmac, still.wind, still.freewheelTurns]).toEqual([0, 0, 0]);
  expect(slow.tarmac).toBeGreaterThan(0);
  expect(slow.wind).toBe(0);
  expect(fast.tarmac).toBeGreaterThan(slow.tarmac);
  expect(fast.wind).toBeGreaterThan(0.3);
});

test("cobbles rumble and gravel crackles, only while the rider moves", () => {
  const on = (surface: Surface, speedMps: number) => rideSounds({ speedMps, cadenceRpm: 85, powerW: 200, place: SILENCE, surface });
  expect([on("tarmac", 8).cobbles, on("tarmac", 8).gravel, on("cobbles", 0).cobbles, on("cobbles", 8).gravel]).toEqual([0, 0, 0, 0]);
  expect(on("cobbles", 8).cobbles).toBeGreaterThan(0.3);
  expect(on("gravel", 8).gravel).toBeGreaterThan(0.3);
});

test("the freewheel ticks only while the bike rolls and the rider does not pedal", () => {
  expect(listen(10).freewheelTurns).toBe(0);
  expect(listen(10, 0, 0).freewheelTurns).toBeCloseTo(4.8, 1);
  expect(listen(0, 0, 0).freewheelTurns).toBe(0);
  // Without a cadence sensor, power shows that the rider pedals.
  const unknown = { speedMps: 10, cadenceRpm: undefined, place: SILENCE, surface: "tarmac" as const };
  expect(rideSounds({ ...unknown, powerW: 200 }).freewheelTurns).toBe(0);
  expect(rideSounds({ ...unknown, powerW: undefined }).freewheelTurns).toBeGreaterThan(0);
});

test("rain sounds the same at any speed, and there is none unless it rains", () => {
  const rain = (speedMps: number, rain?: number) => rideSounds({ speedMps, powerW: 200, cadenceRpm: 85, place: SILENCE, surface: "tarmac", ...(rain === undefined ? {} : { rain }) }).rain;
  expect([rain(0, 0.7), rain(12, 0.7), rain(12)]).toEqual([0.7, 0.7, 0]);
});

test("birds sing most near woods, less in towns and high mountains", () => {
  const road = new Road([[0, 0, 0], [500, 0, 0], [1000, 0, 0]], false);
  const location = { latitude: 46, longitude: 8, middleLatitude: 46 };
  const birds = (cover: Cover, heightM = 500) => {
    const high = new Road(road.samples.map(({ east, north }) => [east, north, heightM]), false);
    return new World(high, 1, new Ground({ heightAt: () => heightM }, location, { coverAt: () => cover })).soundsAt(500).birds;
  };
  expect(birds("trees")).toBe(1);
  expect(birds("grass")).toBeLessThan(birds("trees"));
  expect(birds("buildings")).toBeLessThan(birds("grass"));
  expect(birds("bare", 2700)).toBeLessThan(0.15);
  expect(new World(road, 1).soundsAt(500).birds).toBeGreaterThan(0.3);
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

test("random pieces of a recording always fit in it, and never start where the last one did", () => {
  const random = randomNumbers(3);
  let last: Piece | undefined;
  const starts = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    const piece = nextPiece(14, last, random);
    const isInside = piece.fromS >= 0 && piece.fromS + piece.lengthS * piece.rate * 1.15 <= 14; // 1.15 at the highest speed
    expect(isInside, JSON.stringify(piece)).toBe(true);
    if (last) expect(Math.abs(piece.fromS - last.fromS)).toBeGreaterThan(1.5);
    starts.add(Math.round(piece.fromS * 100));
    last = piece;
  }
  expect(starts.size).toBeGreaterThan(700);
});
