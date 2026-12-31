// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { Ride } from "../src/core/ride/ride.ts";
import { FIRST_ROUTE } from "./first-route.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { Road } from "../src/core/route/route.ts";
import { LIMITS } from "../src/core/trainer.ts";
import { GRASS_FIELDS, GRASS_REACH, ROAD_WIDTH_M, World } from "../src/world/generate.ts";
import { CELL_M, TILE_CELLS, TILE_ROW } from "../src/world/land.ts";

const road = new Road(FIRST_ROUTE.segments[0]!.points);
const everyMetre = Array.from({ length: Math.floor(road.lengthM) }, (_, d) => d);

describe("the first route", () => {
  test("is a loop of about 4 km with a real climb", () => {
    expect(road.lengthM).toBeGreaterThan(3500);
    expect(road.lengthM).toBeLessThan(5000);
    const heights = road.samples.map((s) => s.height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(60);
  });

  test("closes without a jump, and any distance is on it", () => {
    const [end, start] = [road.at(road.lengthM - 0.01), road.at(0)];
    expect(Math.hypot(end.east - start.east, end.north - start.north, end.height - start.height)).toBeLessThan(0.1);
    expect(road.at(road.lengthM + 100).east).toBeCloseTo(road.at(100).east);
    expect(road.at(-100).east).toBeCloseTo(road.at(road.lengthM - 100).east);
  });

  test("stays within what the trainer may be sent, and never changes suddenly", () => {
    for (const d of everyMetre) {
      const { gradientPercent } = road.at(d);
      expect(gradientPercent).toBeGreaterThanOrEqual(LIMITS.gradientPercent.min);
      expect(gradientPercent).toBeLessThanOrEqual(LIMITS.gradientPercent.max);
      expect(Math.abs(road.at(d + 5).gradientPercent - gradientPercent)).toBeLessThan(1);
    }
  });

  test("the gradient matches the visible road", () => {
    for (const d of everyMetre) {
      const rise = road.at(d + 5).height - road.at(d - 5).height;
      expect(Math.abs(road.at(d).gradientPercent - rise * 10)).toBeLessThan(0.7);
    }
  });
});

describe("heights and climbs", () => {
  const elevation = new Elevation(road);

  test("height gained grows with the road, and carries on over laps", () => {
    let gainedM = 0;
    for (const d of everyMetre.slice(1)) {
      gainedM += Math.max(0, road.at(d).height - road.at(d - 1).height);
      expect(Math.abs(elevation.gainedM(d) - gainedM)).toBeLessThan(0.5);
    }
    expect(elevation.gainedM(0)).toBe(0);
    expect(elevation.gainedM(road.lengthM)).toBeCloseTo(elevation.climbPerLapM);
    expect(elevation.gainedM(road.lengthM * 2 + 500)).toBeCloseTo(elevation.climbPerLapM * 2 + elevation.gainedM(500));
  });

  test("counts down to the highest point during the climb, and only then", () => {
    const summit = everyMetre.reduce((a, b) => (road.at(b).height > road.at(a).height ? b : a));
    expect(Math.abs(elevation.toTopM(summit - 500)! - 500)).toBeLessThan(6);
    expect(Math.abs(elevation.toTopM(road.lengthM + summit - 100)! - 100)).toBeLessThan(6);
    expect(elevation.toTopM(summit + 50)).toBeUndefined();
    expect(elevation.toTopM(0)).toBeUndefined();
  });

  test("a climb over the start line is one climb", () => {
    const startM = 40;
    const hill = new Road([[0, 0, 50], [500, 500, 90], [0, 1000, 50], [-500, 500, 10]]);
    const before = new Elevation(hill).toTopM(hill.lengthM - startM)!;
    expect(new Elevation(hill).toTopM(hill.lengthM + startM)).toBeCloseTo(before - 2 * startM);
  });
});

describe("the world", () => {
  /** All of a world at once, which the game never needs. */
  const wholeWorld = (seed: number) => {
    const made = new World(road, seed);
    const stretches = made.stretches.map((_, i) => made.stretch(i));
    const { land } = made;
    return {
      land,
      trees: stretches.flatMap((s) => s.trees), bushes: stretches.flatMap((s) => s.bushes), rocks: stretches.flatMap((s) => s.rocks),
      flowers: stretches.flatMap((s) => s.flowers), grass: stretches.map((s) => s.grass),
      roadside: { houses: stretches.flatMap((s) => s.roadside.houses), fences: stretches.flatMap((s) => s.roadside.fences), signs: stretches.flatMap((s) => s.roadside.signs) },
    };
  };
  const world = wholeWorld(7);

  test("land never covers the road, and stays close below it", () => {
    for (const d of everyMetre) {
      const { east, north, height, heading } = road.at(d);
      for (const side of [-3.5, 0, 3.5]) {
        const gap = height - world.land.heightAt(east + Math.sin(heading) * side, north - Math.cos(heading) * side);
        expect(gap).toBeGreaterThan(0.03);
        expect(gap).toBeLessThan(0.7);
      }
    }
  });

  test("no tree stands on the road", () => {
    expect(world.trees.length).toBeGreaterThan(1000);
    for (const tree of world.trees) {
      const distance = Math.min(...road.samples.map((s) => Math.hypot(s.east - tree.east, s.north - tree.north)));
      expect(distance).toBeGreaterThan(8);
    }
  });

  test("nothing else grows or lies on the road either, and everything stands on the land", () => {
    const tufts = world.grass.flatMap((grass) => Array.from({ length: Math.floor(grass.length / GRASS_FIELDS / 50) }, (_, i) => {
      const [east, north, height] = grass.subarray(i * 50 * GRASS_FIELDS);
      return { east: east!, north: north!, height: height! };
    }));
    for (const places of [world.bushes, world.rocks, world.flowers, tufts]) {
      expect(places.length).toBeGreaterThan(300);
      for (const { east, north, height } of places) {
        const distance = Math.min(...road.samples.map((s) => Math.hypot(s.east - east, s.north - north)));
        expect(distance).toBeGreaterThan(ROAD_WIDTH_M / 2 + 0.5);
        expect(Math.abs(height - world.land.heightAt(east, north))).toBeLessThan(0.01);
      }
    }
  });

  test("patches of grass do not reach over the road", () => {
    for (const grass of world.grass) {
      for (let i = 0; i < grass.length; i += GRASS_FIELDS * 20) {
        const [east, north, , sizeM] = grass.subarray(i) as unknown as [number, number, number, number];
        const distance = Math.min(...road.samples.map((s) => Math.hypot(s.east - east, s.north - north)));
        expect(distance).toBeGreaterThan(ROAD_WIDTH_M / 2 + GRASS_REACH * sizeM * 0.9);
      }
    }
  });

  test("has every kind of tree, with more conifers higher up", () => {
    const partConifers = (trees: typeof world.trees) => trees.filter(({ kind }) => kind === "spruce" || kind === "pine").length / trees.length;
    expect(new Set(world.trees.map((tree) => tree.kind)).size).toBe(4);
    const byHeight = world.trees.toSorted((a, b) => a.height - b.height);
    const half = byHeight.length / 2;
    expect(partConifers(byHeight.slice(half))).toBeGreaterThan(partConifers(byHeight.slice(0, half)) + 0.1);
  });

  test("has houses, fences and signs beside the road, never on it, and nothing grows through a house", () => {
    const { houses, fences, signs } = world.roadside;
    expect(houses.length).toBeGreaterThan(4);
    expect(fences.length).toBeGreaterThan(5);
    const awayFromRoad = (place: { east: number; north: number }) => Math.min(...road.samples.map((s) => Math.hypot(s.east - place.east, s.north - place.north)));
    for (const house of houses) {
      expect(awayFromRoad(house)).toBeGreaterThan(20);
      for (const tree of world.trees) expect(Math.hypot(house.east - tree.east, house.north - tree.north)).toBeGreaterThan(10);
    }
    for (const thing of [...fences.flat(), ...signs]) expect(awayFromRoad(thing)).toBeGreaterThan(ROAD_WIDTH_M / 2 + 1);
    for (const kind of ["distance", "climb", "top", "descent", "bend"]) expect(signs.some(({ sign }) => sign.kind === kind), kind).toBe(true);
  });

  test("has the snacks of its country beside the road, never on it, with room around them", () => {
    for (const [country, kinds] of [["France", ["wine", "croissant", "cheese"]], ["Italy", ["pizza", "espresso", "gelato"]], ["Belgium", ["fries", "waffle", "beer"]], [undefined, ["duck", "banana"]]] as const) {
      const made = new World(road, 7, undefined, country);
      const stretches = made.stretches.map((_, i) => made.stretch(i));
      const treats = stretches.flatMap(({ roadside }) => roadside.treats);
      expect(new Set(treats.map(({ kind }) => kind))).toEqual(new Set(kinds));
      expect(stretches[0]!.roadside.treats.length).toBe(1); // a rider soon sees the first one
      for (const treat of treats) {
        expect(Math.min(...road.samples.map((s) => Math.hypot(s.east - treat.east, s.north - treat.north)))).toBeGreaterThan(10);
        for (const thing of stretches.flatMap(({ trees, roadside }) => [...trees, ...roadside.fences.flat()])) {
          expect(Math.hypot(thing.east - treat.east, thing.north - treat.north)).toBeGreaterThan(2.5);
        }
      }
    }
  });

  test("is the same every time, and different with another seed", () => {
    // Also when it is made in another order, as for a rider who comes from the other side.
    const again = new World(road, 7);
    const last = again.stretches.length - 1;
    expect(again.stretch(last)).toEqual(new World(road, 7).stretch(last));
    expect(again.stretch(3).trees).toEqual(new World(road, 7).stretch(3).trees);
    expect(new World(road, 8).stretch(3).trees).not.toEqual(again.stretch(3).trees);
  });

  test("squares of land fit together without a step", () => {
    const [a, b] = [world.land.tile(0, 0), world.land.tile(1, 0)];
    for (let row = 0; row <= TILE_CELLS; row++) {
      const at = (row + 1) * TILE_ROW;
      expect(a.heights[at + TILE_CELLS + 1]).toBeCloseTo(b.heights[at + 1]!, 3);
    }
    expect(b.east - a.east).toBe(TILE_CELLS * CELL_M);
  });
});

describe("a ride", () => {
  const start = (powerW?: number) => {
    const ride = new Ride(FIRST_ROUTE, [{ id: "me", massKg: 83 }]);
    if (powerW !== undefined) ride.riders[0]!.powerW = powerW;
    return ride;
  };

  test("climbs slowly, descends fast, and counts laps", () => {
    const ride = start(200);
    const rider = ride.riders[0]!;
    let [slowest, fastest] = [Infinity, 0];
    while (rider.riddenM < ride.road.lengthM) {
      ride.advance(1);
      if (ride.elapsedS > 60) slowest = Math.min(slowest, rider.speedMps * 3.6);
      fastest = Math.max(fastest, rider.speedMps * 3.6);
    }
    expect(slowest).toBeLessThan(13);
    expect(fastest).toBeGreaterThan(50);
    expect(ride.elapsedS / 60).toBeGreaterThan(6);
    expect(ride.elapsedS / 60).toBeLessThan(14);
    expect(rider.position.distanceM).toBeLessThan(30);
    expect(rider.position.segmentId).toBe("main");
  });

  test("does not depend on the frame rate", () => {
    const distances = [1 / 144, 1 / 60, 1 / 20, 1].map((frame) => {
      const ride = start(200);
      for (let i = 0; i < Math.round(200 / frame); i++) ride.advance(frame);
      return ride.shownDistanceM(ride.riders[0]!);
    });
    for (const distance of distances) expect(Math.abs(distance - distances[0]!)).toBeLessThan(0.2);
  });

  test("without power there is no movement on the flat", () => {
    const ride = start();
    ride.advance(10);
    expect(ride.riders[0]!.speedMps).toBeLessThan(1);
  });

  test("a pause stops the clock and the rider, who then goes on at the same speed", () => {
    const ride = start(200);
    const rider = ride.riders[0]!;
    ride.advance(30);
    const [elapsedS, riddenM, speedMps] = [ride.elapsedS, rider.riddenM, rider.speedMps];
    ride.isPaused = true;
    ride.advance(60);
    expect([ride.elapsedS, rider.riddenM, rider.speedMps]).toEqual([elapsedS, riddenM, speedMps]);
    ride.isPaused = false;
    ride.advance(1);
    expect(ride.elapsedS).toBeCloseTo(elapsedS + 1);
    expect(rider.riddenM - riddenM).toBeGreaterThan(speedMps * 0.9);
  });
});

test("just before the end of a road is not its start", () => {
  for (const lengthM of [997, 1234.5, 12603.7, 26281.3]) {
    const road = new Road([[0, 0, 0], [lengthM / 2, 0, 50], [lengthM, 0, 100]], false);
    for (const short of [1e-13, 1e-12, 4e-12, 1e-9]) expect(road.at(road.lengthM - short).height).toBeCloseTo(road.samples.at(-1)!.height, 3);
  }
});
