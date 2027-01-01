// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import type { Building } from "../src/core/route/building.ts";
import type { Cover, RouteLocation } from "../src/core/route/location.ts";
import { rideSounds, SILENCE } from "../src/core/ride/ride-sounds.ts";
import { RoadFinder } from "../src/core/route/road-finder.ts";
import { Road } from "../src/core/route/route.ts";
import { crickets, CRICKETS_S, pealOf } from "../src/adapters/sound/place-sounds.ts";
import { sightShape } from "../src/render/sights.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";
import { SIGHT_SIZES, sightsOf, type SightKind } from "../src/world/sights.ts";

const PLACES = { Scotland: ["United Kingdom", 57.4, -5.7], England: ["United Kingdom", 51.3, -0.3], Provence: ["France", 44.1, 5.2], Alps: ["Switzerland", 46.5, 8.4], Japan: ["Japan", 35.2, 139] } as const;
function worldIn(place: keyof typeof PLACES, { cover = "grass", height = 200, buildings = [] }: { cover?: Cover; height?: number; buildings?: Building[] } = {}): World {
  const [country, latitude, longitude] = PLACES[place];
  const location: RouteLocation = { latitude, longitude, middleLatitude: latitude };
  const road = new Road(Array.from({ length: 500 }, (_, i): [number, number, number] => [i * 10, 40 * Math.sin(i / 15), height]), false);
  return new World(road, 3, new Ground({ heightAt: () => height }, location, { coverAt: () => cover }, { buildings, ways: [] }), country);
}
const box = (east: number, north: number, isChurch = false): Building => ({ corners: [[0, 0], [9, 0], [9, 8], [0, 8]].map(([x, y]) => ({ east: east + x!, north: north + y! })), heightM: 6, isChurch });

describe("things that show which country this is", () => {
  test.each(["Scotland", "England", "Provence", "Alps", "Japan"] as const)("in %s they stand beside the road, clear of it, of fences and of trees", (place) => {
    const world = worldIn(place, { cover: "crops" }); // where few trees grow, which is faster
    const finder = new RoadFinder(world.road.drawn, 25);
    const { village, open } = sightsOf(world.country, world.region);
    const found = world.stretches.map((_, i) => i).filter((i) => i % 6 === 2);
    let count = 0;
    for (const index of found.slice(0, 3)) {
      const { roadside, trees } = world.stretch(index);
      const things = [...roadside.fences.flat(), ...trees];
      for (const { kind, east, north } of roadside.sights) {
        count++;
        expect([...village, ...open]).toContain(kind);
        const { clearM } = SIGHT_SIZES[kind];
        expect(finder.isClear(east, north, 3.5 + clearM), kind).toBe(true);
        expect(Math.min(...things.map((thing) => Math.hypot(thing.east - east, thing.north - north)))).toBeGreaterThan(clearM);
      }
    }
    expect(count).toBeGreaterThan(0);
    expect(worldIn(place, { cover: "crops" }).stretch(2).roadside.sights).toEqual(world.stretch(2).roadside.sights);
  });

  test("highland cows live in Scotland, and nowhere else", () => {
    const kindsIn = (place: keyof typeof PLACES) => { const world = worldIn(place); return Object.values(sightsOf(world.country, world.region)).flat(); };
    expect(kindsIn("Scotland")).toContain("highlandCows");
    for (const place of ["England", "Provence", "Alps", "Japan"] as const) expect(kindsIn(place)).not.toContain("highlandCows");
    expect(sightsOf("Ireland", "scotland").open).not.toContain("highlandCows");
  });

  test.each(Object.keys(SIGHT_SIZES) as SightKind[])("%s can be drawn, and fits in its place", (kind) => {
    const shape = sightShape(kind, 0.6);
    for (const name of ["position", "normal", "color", "surface"]) expect(Array.from(shape.getAttribute(name).array).every(Number.isFinite), name).toBe(true);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    expect(min.y).toBeLessThan(-0.1); // no gap below it on a slope
    expect(max.y).toBeGreaterThan(0.7);
    const isMill = kind === "windmill" || kind === "whiteMill"; // the sails are higher than trees and fences
    for (const reach of [-min.x, max.x, -min.z, max.z]) expect(reach).toBeLessThan(SIGHT_SIZES[kind].clearM + (isMill ? 2.5 : 0.3));
  });
});

describe("sounds that belong to a place", () => {
  test("cicadas sing by day in the warm south, and crickets at night", () => {
    const place = worldIn("Provence", { cover: "trees" }).soundsAt(2000);
    expect(place.cicadas).toBeGreaterThan(0.9);
    const at = (awake: number, falling = 0) => rideSounds({ speedMps: 8, powerW: 200, cadenceRpm: 85, surface: "tarmac", place, awake, falling });
    expect([at(1).cicadas > 0, at(1).crickets, at(0).cicadas, at(0).crickets > 0]).toEqual([true, 0, 0, true]);
    expect(at(1, 1).cicadas).toBe(0);
    expect(worldIn("Provence", { cover: "trees", height: 1500 }).soundsAt(2000).cicadas).toBe(0);
    expect(worldIn("Scotland", { cover: "trees" }).soundsAt(2000)).toMatchObject({ cicadas: 0, crickets: 0 });
  });

  test("bells ring near a church, louder when it is closer, and deep ones in Japan", () => {
    const buildings = [box(2000, 60, true), box(4000, 70)];
    const world = worldIn("Alps", { buildings });
    const bells = [1900, 1700, 1000].map((distanceM) => world.soundsAt(distanceM).bells);
    expect(bells[0]).toBeGreaterThan(bells[1]!);
    expect(bells[1]).toBeGreaterThan(0);
    expect(bells[2]).toBe(0);
    expect(worldIn("Japan", { buildings }).soundsAt(2000).bellHz).toBeLessThan(world.soundsAt(2000).bellHz / 2);
  });

  test("cowbells only ring on the meadows of the Alps", () => {
    const heard = (place: keyof typeof PLACES, cover: Cover) => { const world = worldIn(place, { cover }); return Array.from({ length: 40 }, (_, i) => world.soundsAt(i * 100).cowbells); };
    expect(Math.max(...heard("Alps", "grass"))).toBeGreaterThan(0.5);
    expect(Math.min(...heard("Alps", "grass"))).toBeLessThan(0.3); // herds are here and there
    expect(Math.max(...heard("Alps", "trees"), ...heard("Scotland", "grass"))).toBe(0);
  });

  test("crickets go round without a click, and a bell rests after some strikes", () => {
    const at = crickets(48000);
    const samples = Array.from({ length: CRICKETS_S * 48000 }, (_, i) => at(i));
    expect(Math.max(...samples.slice(0, 20000).map(Math.abs))).toBeLessThanOrEqual(1.2);
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(0.7);
    for (const value of [0, 0.5, 0.999]) {
      const { strikes, restS } = pealOf(() => value);
      expect(strikes >= 5 && strikes <= 9 && restS >= 30).toBe(true);
    }
  });

  test("there is nothing to hear in silence", () => {
    const { birds, bells, cicadas, crickets, cowbells } = rideSounds({ speedMps: 8, powerW: 200, cadenceRpm: 85, surface: "tarmac", place: SILENCE });
    expect([birds, bells, cicadas, crickets, cowbells]).toEqual([0, 0, 0, 0, 0]);
  });
});
