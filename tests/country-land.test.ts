// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import type { Cover, RouteLocation } from "../src/core/route/location.ts";
import { Road } from "../src/core/route/route.ts";
import { landColor } from "../src/render/land-color.ts";
import { ownTreeAt, treesOf } from "../src/world/climate.ts";
import { cropsOf, fieldAt, plantsIn } from "../src/world/fields.ts";
import { World } from "../src/world/generate.ts";
import { Ground } from "../src/world/ground.ts";

const PLACES = { France: [44.1, 5.2], Netherlands: [52, 5], Japan: [35.2, 139], Australia: [-38, 145], "United Kingdom": [57, -5] } as const;
function worldIn(country: keyof typeof PLACES, cover: Cover, height = 100): World {
  const [latitude, longitude] = PLACES[country];
  const location: RouteLocation = { latitude, longitude, middleLatitude: latitude };
  const road = new Road(Array.from({ length: 120 }, (_, i): [number, number, number] => [i * 10, 0, height]), false);
  return new World(road, 1, new Ground({ heightAt: () => height }, location, { coverAt: () => cover }), country);
}

describe("land that belongs to a place", () => {
  test.each([["France", "lavender"], ["Netherlands", "redTulips"], ["Japan", "rice"]] as const)("fields in %s have the crops of the country, in rows beside the road", (country, kind) => {
    const world = worldIn(country, "crops");
    expect(cropsOf(country, world.region)).toContain(kind);
    const crops = world.stretches.flatMap((_, i) => world.stretch(i).crops);
    expect(crops.length, country).toBeGreaterThan(2000);
    // One check for all plants together: there are many thousands.
    const sown = cropsOf(country, world.region);
    expect([...new Set(crops.map((plant) => plant.kind))].filter((grown) => !sown.includes(grown))).toEqual([]);
    expect(crops.filter(({ east, north }) => east > 0 && east < 1190 && Math.abs(north) <= 9)).toEqual([]);
    // Stretches share a field, but no plant stands there twice.
    expect(new Set(crops.map(({ east, north }) => `${east.toFixed(2)} ${north.toFixed(2)}`)).size).toBe(crops.length);
  });

  test("there are no crops where a map shows none", () => {
    const world = worldIn("France", "grass");
    expect(world.stretches.flatMap((_, i) => world.stretch(i).crops)).toEqual([]);
  });

  test("rows go on in the next square", () => {
    const whole = plantsIn("vines", 0.4, 0, 0, 20).length;
    const parts = [[0, 0], [10, 0], [0, 10], [10, 10]].map(([x, y]) => plantsIn("vines", 0.4, x!, y!, 10).length);
    expect(parts.reduce((a, b) => a + b)).toBe(whole);
  });

  test("a place is always in the same field", () => {
    expect(fieldAt("France", "provence", 1234, -567)).toEqual(fieldAt("France", "provence", 1234, -567));
  });

  test("woods have the trees of the country", () => {
    const kinds = (country: keyof typeof PLACES) => new Set(worldIn(country, "trees").stretch(4).trees.map(({ kind }) => kind));
    expect(kinds("Australia")).toEqual(new Set(["eucalyptus"]));
    expect(kinds("Japan")).toContain("cedar");
    expect(ownTreeAt("Colombia", 0.85, 0.3)).toBe("frailejon");
    expect(ownTreeAt("Belgium", 0.1, 0.3)).toBeUndefined();
    for (const country of ["Australia", "Japan", "Colombia"]) expect(treesOf("temperate", country)).toContain(ownTreeAt(country, 0.1, 0.9));
  });

  test("the grass beside the road never has the colour of a crop", () => {
    const { land } = worldIn("Netherlands", "crops");
    for (let east = 0; east < 1100; east += 20) {
      const { r, g } = landColor(land, "crops", east, 12, 100, 1);
      expect(g).toBeGreaterThan(r);
    }
  });

  test("Scottish hills are purple with heather, and the coast is green", () => {
    const { land } = worldIn("United Kingdom", "grass", 300);
    const average = (height: number) => {
      const all = Array.from({ length: 60 }, (_, i) => landColor(land, "grass", i * 45, i * 31, height, 1));
      return all.reduce((sum, { r, g }) => sum + r - g, 0);
    };
    expect(average(300)).toBeGreaterThan(0);
    expect(average(0)).toBeLessThan(0);
  });
});
