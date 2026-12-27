// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { CoverTiles } from "../src/adapters/terrain/cover-tiles.ts";
import { heightsOf, TerrainTiles } from "../src/adapters/terrain/terrain-tiles.ts";
import { toDegrees, toMetres, type Cover } from "../src/core/route/location.ts";
import { Road } from "../src/core/route/route.ts";
import { routeFromTrack } from "../src/core/route/track.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

const location = { latitude: 46.5, longitude: 10.4, middleLatitude: 46.6 };

test("metres and degrees are each other's opposite", () => {
  const { latitude, longitude } = toDegrees(location, 12_345, -6789);
  const back = toMetres(location, latitude, longitude);
  expect(back.east).toBeCloseTo(12_345, 3);
  expect(back.north).toBeCloseTo(-6789, 3);
});

test("reads heights from colours, and leaves out the bottom of the sea", () => {
  expect([...heightsOf(new Uint8ClampedArray([128, 0, 0, 255, 135, 208, 128, 255, 120, 0, 0, 255]))]).toEqual([0, 2000.5, -7]);
});

/** Pretend pictures of a slope: every pixel is as high as its place on the map of the world, from the north. */
const PIXEL_M = 0.05;
const slope = async (url: string) => {
  const [zoom, , y] = url.match(/(\d+)\/(\d+)\/(\d+)\.png$/)!.slice(1).map(Number) as [number, number, number];
  const scale = 2 ** (12 - zoom); // heights are the same in all sizes of pictures
  return Float32Array.from({ length: 256 * 256 }, (_, i) => ((y * 256 + Math.floor(i / 256) + 0.5) * scale - 370_000) * PIXEL_M);
};

test("heights go on smoothly from one picture to the next, also where only coarse ones are known", async () => {
  const map = await TerrainTiles.around(location, [{ east: 0, north: 0 }], () => {}, slope);
  let previous = map.heightAt(46.5, 10.4);
  for (let north = 100; north < 38_000; north += 100) {
    const { latitude, longitude } = toDegrees(location, north / 3, north);
    const height = map.heightAt(latitude, longitude);
    expect(previous - height).toBeCloseTo((100 / 26.3) * PIXEL_M, 1); // a pixel is about 26 m there
    previous = height;
  }
});

test("a picture that cannot be loaded is an error, not a hole in the land", async () => {
  await expect(TerrainTiles.around(location, [{ east: 0, north: 0 }], () => {}, async () => Promise.reject(new Error("no internet")))).rejects.toThrow("no internet");
});

test("the real land meets the road, and further away it is as high as on the map", () => {
  // The map has a mountainside that the road crosses, and is 12 m lower than the ride was recorded.
  const track = Array.from({ length: 400 }, (_, i) => ({ latitude: 46.5, longitude: 10.4 + (i * 10) / 76_000, heightM: 1000 + i * 0.4 }));
  const { route } = routeFromTrack(track, "Test", "id", 1);
  const segment = route.segments[0]!;
  const road = new Road(segment.points, segment.isLoop);
  const map = { heightAt: (latitude: number, longitude: number) => 988 + (longitude - 10.4) * 76_000 * 0.04 + (latitude - 46.5) * 111_195 * 0.5 };
  const { land } = new World(road, 1, new Ground(map, route.location!));
  for (const { east, north, height } of road.samples) {
    for (const away of [0, 3, -3]) expect(land.heightAt(east, north + away)).toBeLessThan(height);
    expect(land.heightAt(east, north)).toBeGreaterThan(height - 1);
  }
  expect(land.heightAt(2000, 400)).toBeCloseTo(988 + 80 + 200 + 12, -1);
  expect(land.farHeightAt(2000, 20_000)).toBeCloseTo(988 + 80 + 10_000 + 12, -1);
});

test("in tight hairpins, land never covers a road", () => {
  // Five straight parts of 150 m, 18 m apart, up a steep mountainside.
  const track: { latitude: number; longitude: number; heightM: number }[] = [];
  const add = (east: number, north: number) => track.push({ latitude: 46.5 + north / 111_195, longitude: 10.4 + east / 76_540, heightM: 1000 + track.length * 0.4 });
  for (let leg = 0; leg < 5; leg++) {
    const isBack = leg % 2 === 1;
    for (let m = 0; m <= 150; m += 5) add(isBack ? 150 - m : m, leg * 18);
    for (let angle = 0.5; angle < 3; angle += 0.5) add((isBack ? 0 : 150) + (isBack ? -9 : 9) * Math.sin(angle), leg * 18 + 9 - 9 * Math.cos(angle));
  }
  const { route } = routeFromTrack(track, "Test", "id", 1);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  expect(road.lengthM).toBeGreaterThan(0.95 * 5 * (150 + 9 * Math.PI)); // bends are not cut off
  const map = { heightAt: (latitude: number) => 1000 + (latitude - 46.5) * 111_195 * 0.7 };
  for (const ground of [undefined, new Ground(map, route.location!)]) {
    const { land } = new World(road, 1, ground);
    for (const { east, north, height, heading } of road.samples.slice(2, -2)) {
      for (const away of [-3.5, 0, 3.5]) expect(land.heightAt(east + Math.sin(heading) * away, north - Math.cos(heading) * away)).toBeLessThan(height);
    }
  }
});

test("reads what covers the land, also where two sheets of the map meet and where the map ends", async () => {
  const asked: string[] = [];
  // Woods on every sheet west of 9 degrees, and water on the others. One sheet does not exist.
  const paint = async (url: string) => {
    asked.push(url);
    const west = Number(url.match(/N\d\dE(\d{3})/)![1]);
    const [zoom, x] = url.match(/(\d+)\/(\d+)\/\d+@/)!.slice(1).map(Number) as [number, number];
    if (url.includes("N42")) return undefined;
    return Uint8ClampedArray.from({ length: 256 * 256 * 4 }, (_, i) => {
      const longitude = ((x + (Math.floor(i / 4) % 256) / 256) / 2 ** zoom) * 360 - 180;
      const isMine = longitude >= west && longitude < west + 3;
      return isMine ? (west < 9 ? [0, 100, 0, 255] : [0, 100, 200, 255])[i % 4]! : 0;
    });
  };
  const map = await CoverTiles.around({ latitude: 45.05, longitude: 8.999, middleLatitude: 45 }, [{ east: 0, north: 0 }], () => {}, paint);
  expect(new Set(asked.map((url) => url.match(/v200_(\w+)/)![1]))).toEqual(new Set(["N45E006", "N45E009", "N42E006", "N42E009"]));
  for (const away of [0.005, 0.3]) {
    expect(map.coverAt(45.05, 9 - away)).toBe("trees");
    expect(map.coverAt(45.05, 9 + away)).toBe("water");
  }
  expect(map.coverAt(44.68, 9.01)).toBeUndefined();
});

test("trees stand only in real woods, nothing stands in water, and the sea is level", () => {
  const track = Array.from({ length: 300 }, (_, i) => ({ latitude: 46.5, longitude: 10.4 + (i * 10) / 76_000, heightM: 20 }));
  const { route } = routeFromTrack(track, "Test", "id", 1);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  // Woods in the north, and in the south a sea that touches the road.
  const map = { heightAt: (latitude: number) => (latitude < 46.5 ? -7 : 20) };
  const covers = { coverAt: (latitude: number): Cover => (latitude < 46.5 ? "water" : "trees") };
  const ground = new Ground(map, route.location!, covers);
  expect(ground.heightAt(100, -500)).toBe(0);
  const world = new World(road, 1, ground);
  const stretches = world.stretches.map((_, i) => world.stretch(i));
  expect(stretches.flatMap(({ trees }) => trees).length).toBeGreaterThan(1000);
  for (const { trees, bushes, rocks, roadside } of stretches) {
    for (const { north } of [...trees, ...bushes, ...rocks, ...roadside.houses, ...roadside.treats]) expect(north).toBeGreaterThan(-27); // the roundabouts at both ends need land too
  }
  expect(world.land.coverAt(100, -5)).toBe("grass"); // not on the road
});
