// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { Road } from "../src/core/route/route.ts";
import { roadStyleOf } from "../src/render/road-style.ts";
import { keepsLeft } from "../src/world/driving-side.ts";
import { World } from "../src/world/generate.ts";

describe("roads as they are in a country", () => {
  test("people ride on the left where they do", () => {
    expect(["United Kingdom", "Ireland", "Japan", "South Africa", "Australia"].every(keepsLeft)).toBe(true);
    expect(["Belgium", "France", "United States", "Norway", undefined].some(keepsLeft)).toBe(false);
  });

  test("the left is known by the names that the game gives to countries", () => {
    const names = new Intl.DisplayNames("en", { type: "region" });
    for (const code of ["GB", "IE", "JP", "ZA", "AU", "NZ", "HK", "MO", "SH", "LC", "VC", "KN", "AG", "TT", "TL", "IM", "BN", "SZ"]) expect(keepsLeft(names.of(code)), code).toBe(true);
  });

  test("lines have the colours of the country", () => {
    const isYellow = (line?: { color: { r: number; b: number } }) => line !== undefined && line.color.r > 2 * line.color.b;
    const seen = (country: string) => { const { middle, edge } = roadStyleOf(country); return [isYellow(middle), isYellow(edge)]; };
    expect(seen("Norway")).toEqual([true, false]);
    expect(seen("United States")).toEqual([true, false]);
    expect(seen("Ireland")).toEqual([false, true]);
    expect(seen("Germany")).toEqual([false, false]);
    expect(roadStyleOf("Antarctica").edge).toBeUndefined();
  });

  test("posts stand beside the road, and near is where people ride", () => {
    const points = Array.from({ length: 101 }, (_, i): [number, number, number] => [i * 20, 0, 0]);
    for (const side of [1, -1] as const) {
      const world = new World(new Road(points, false, side), 1);
      const posts = world.stretches.flatMap((_, i) => world.stretch(i).roadside.posts);
      expect(posts.length).toBeGreaterThan(40);
      for (const { north, isNear } of posts) {
        expect(Math.abs(north)).toBeCloseTo(4.15, 1);
        expect(isNear).toBe(Math.sign(-north) === side);
      }
      const signs = world.stretches.flatMap((_, i) => world.stretch(i).roadside.signs).filter(({ sign }) => sign.kind === "distance");
      expect(signs.length).toBeGreaterThan(0);
      for (const { north } of signs) expect(Math.sign(-north)).toBe(side);
    }
  });

  test("the road is drawn in the same place for both, so that the same maps are loaded beforehand", () => {
    const points = Array.from({ length: 41 }, (_, i): [number, number, number] => [i * 20, Math.sin(i / 5) * 60, i]);
    expect(new Road(points, false, -1).drawn).toEqual(new Road(points, false, 1).drawn);
  });
});
