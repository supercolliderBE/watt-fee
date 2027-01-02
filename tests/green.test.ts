// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import type { Green } from "../src/core/route/green.ts";
import type { Cover } from "../src/core/route/location.ts";
import { Road } from "../src/core/route/route.ts";
import { isWidthList, widthsOver } from "../src/core/route/width.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

const road = new Road(Array.from({ length: 41 }, (_, i): [number, number, number] => [i * 20, 0, 100]), false);
const shape = (east: number, north: number, long: number, wide: number, turn = 0) => [[0, 0], [long, 0], [long, wide], [0, wide]].map(([x, y]) => ({ east: east + x! * Math.cos(turn) - y! * Math.sin(turn), north: north + x! * Math.sin(turn) + y! * Math.cos(turn) }));
const house = { corners: shape(700, 30, 10, 10), heightM: 8, isChurch: false };
const worldOf = (greens: Green[], cover: Cover = "crops") =>
  new World(road, 1, new Ground({ heightAt: () => 100 }, { latitude: 50.5, longitude: 5.2, middleLatitude: 50.5 }, { coverAt: () => cover }, { buildings: [house], ways: [], greens }), "Belgium");

test("parks, sports fields and squares outside towns lie where the map has them", () => {
  const greens: Green[] = [{ kind: "lawn", corners: shape(100, 20, 60, 60) }, { kind: "square", corners: shape(300, 20, 60, 60) }, { kind: "pitch", corners: shape(500, 20, 100, 60) }];
  const { land } = worldOf(greens);
  expect([130, 330, 550, 420].map((east) => land.coverAt(east, 50))).toEqual(["grass", "paved", "grass", "crops"]);
  expect([130, 550, 420].map((east) => land.isMown(east, 50))).toEqual([true, true, false]);
  // The trees of a park stay, but none stand on a sports field.
  const wood = worldOf(greens, "trees");
  expect(wood.land.coverAt(130, 50)).toBe("trees");
  const trees = wood.stretches.flatMap((_, i) => wood.stretch(i).trees);
  expect(trees.length).toBeGreaterThan(50);
  expect(trees.some(({ east, north }) => east > 510 && east < 590 && north > 30 && north < 70)).toBe(false);
  expect(worldOf(greens, "water").land.coverAt(330, 50)).toBe("water");
});

test("the size of a sports field tells what it is for, and none lies on the road", () => {
  const all = [...worldOf([
    { kind: "pitch", corners: shape(100, 30, 105, 68, 0.3) }, { kind: "pitch", corners: shape(300, 40, 17, 36) },
    { kind: "pitch", corners: shape(500, -20, 100, 60) }, { kind: "lawn", corners: shape(600, 30, 105, 68) },
  ]).pitches.values()].flat();
  expect(all.map(({ kind }) => kind)).toEqual(["football", "tennis"]);
  expect(all[0]!.longM).toBeCloseTo(105);
  expect(Math.abs(Math.sin(all[0]!.heading))).toBeCloseTo(Math.sin(0.3));
  expect(Math.abs(Math.sin(all[1]!.heading))).toBeCloseTo(1);
});

test("a width that somebody measured wins from the usual one", () => {
  expect(widthsOver([[0, 0], [200, 4.5], [500, 0]], [[0, 7.5], [300, 5]])).toEqual([[0, 7.5], [200, 4.5], [500, 5]]);
  expect(widthsOver([], [[0, 6]])).toEqual([[0, 6]]);
  expect(isWidthList([[0, 0], [200, 4.5]])).toBe(true);
  for (const wrong of [[[0, 40]], [[0, 1]], [[5, 4], [5, 5]], [["0", 4]], "x"]) expect(isWidthList(wrong)).toBe(false);
});
