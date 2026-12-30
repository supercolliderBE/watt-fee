// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { loadFoundGraphics, loadGraphics, saveFoundGraphics, saveGraphics } from "../src/adapters/storage/graphics-choice.ts";
import { GRAPHICS, GraphicsGuide, type Graphics } from "../src/core/graphics.ts";
import { DETAIL } from "../src/render/detail.ts";

test("the graphics are remembered for this computer, apart from the riders", () => {
  const saved = new Map<string, string>();
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
  expect(loadGraphics(storage)).toBe("automatic");
  expect(loadFoundGraphics(storage)).toBeUndefined();
  saveGraphics(storage, "simple");
  saveFoundGraphics(storage, "beautiful");
  expect([loadGraphics(storage), loadFoundGraphics(storage)]).toEqual(["simple", "beautiful"]);
  expect([...saved.keys()]).toEqual(["watt-fee.graphics", "watt-fee.graphics-found"]);
  for (const key of saved.keys()) saved.set(key, "frogs");
  expect([loadGraphics(storage), loadFoundGraphics(storage)]).toEqual(["automatic", undefined]);
});

/** Draws for so many seconds on a computer that needs `msFor` a level, and gives the levels that it went to. */
function draw(guide: GraphicsGuide, seconds: number, msFor: (level: Graphics) => number, standsStill = true): Graphics[] {
  const levels: Graphics[] = [];
  for (let ms = 0; ms < seconds * 1000; ms += msFor(guide.level)) if (guide.add(msFor(guide.level), standsStill)) levels.push(guide.level);
  return levels;
}

test("a fast computer goes up, but only while the rider stands still", () => {
  const guide = new GraphicsGuide();
  expect(draw(guide, 60, () => 16.7, false)).toEqual([]);
  expect(draw(guide, 10, () => 16.7)).toEqual(["beautiful"]);
});

test("a slow computer goes down within seconds, also during a ride, and stays there", () => {
  const guide = new GraphicsGuide("beautiful");
  expect(draw(guide, 8, () => 50, false)).toEqual(["normal"]);
  expect(draw(guide, 8, () => 50, false)).toEqual(["simple"]);
  expect(draw(guide, 60, () => 50)).toEqual([]);
  expect(draw(guide, 60, () => 16.7)).toEqual([]);
});

test("a level that is too heavy is tried once, and not again and again", () => {
  const guide = new GraphicsGuide();
  expect(draw(guide, 300, (level) => (level === "beautiful" ? 33.3 : 16.7))).toEqual(["beautiful", "normal"]);
});

test("a hiccup or a hidden window changes nothing", () => {
  const guide = new GraphicsGuide("beautiful");
  let n = 0;
  expect(draw(guide, 60, () => (++n % 10 === 0 ? 120 : 16.7))).toEqual([]);
  expect(draw(guide, 60, () => 1000)).toEqual([]);
});

test("each level draws more than the one before", () => {
  const levels = GRAPHICS.map((name) => DETAIL[name]);
  for (const part of ["mostPixels", "shadowPixels", "shadowM", "treeDetail", "grassM", "grassPart", "contactSamples"] as const) {
    expect(levels.map((level) => level[part]), part).toEqual(levels.map((level) => level[part]).sort((a, b) => a - b));
    expect(new Set(levels.map((level) => level[part])).size, part).toBe(3);
  }
  for (const part of ["farStep", "riderStep"] as const) expect(levels.map((level) => level[part]), part).toEqual(levels.map((level) => level[part]).sort((a, b) => b - a));
});
