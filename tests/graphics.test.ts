// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { loadGraphics, saveGraphics } from "../src/adapters/storage/graphics-choice.ts";
import { GRAPHICS } from "../src/core/graphics.ts";
import { DETAIL } from "../src/render/detail.ts";

test("the graphics are remembered for this computer, apart from the riders", () => {
  const saved = new Map<string, string>();
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
  expect(loadGraphics(storage)).toBeUndefined();
  saveGraphics(storage, "simple");
  expect(loadGraphics(storage)).toBe("simple");
  expect([...saved.keys()]).toEqual(["watt-fee.graphics"]);
  saved.set("watt-fee.graphics", "frogs");
  expect(loadGraphics(storage)).toBeUndefined();
});

test("each level draws more than the one before", () => {
  const levels = GRAPHICS.map((name) => DETAIL[name]);
  for (const part of ["mostPixels", "shadowPixels", "shadowM", "treeDetail", "grassM", "grassPart"] as const) {
    expect(levels.map((level) => level[part]), part).toEqual(levels.map((level) => level[part]).sort((a, b) => a - b));
    expect(new Set(levels.map((level) => level[part])).size, part).toBe(3);
  }
  for (const part of ["farStep", "riderStep"] as const) expect(levels.map((level) => level[part]), part).toEqual(levels.map((level) => level[part]).sort((a, b) => b - a));
});
