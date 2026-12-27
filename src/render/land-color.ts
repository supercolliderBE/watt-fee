// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";
import type { Cover } from "../core/route/location.ts";
import type { Land } from "../world/land.ts";
import { noise } from "../world/random.ts";

const [GREEN, DRY, ROCK, SNOW] = [new Color(0x74984a), new Color(0xa89a58), new Color(0x8d8578), new Color(0xf1f5f8)];
const FIELDS = [new Color(0x8fa552), new Color(0xc2ad63), new Color(0x7d9a48), new Color(0xa08a5c)];
const FIELD_M = 140;
/** The other covers. Water gets its look from the material. */
const COVERS: Partial<Record<Cover, Color>> = {
  trees: new Color(0x4c6b34), shrubs: new Color(0x8b8f50), buildings: new Color(0x8f9470), bare: new Color(0xbfb8a8),
  snow: SNOW, water: new Color(0x4f7f95), wetland: new Color(0x6f8248), moss: new Color(0x8c9160),
};
/** Water is level. Where the map has it on a slope, a satellite saw a dark shadow. */
export const isWater = (cover: Cover | undefined, up: number): boolean => cover === "water" && up > 0.97;
const part = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The colour of land at a place, and `up`: 1 if it is level, less if it is steep. Steep land is rock, high land
 * is dry grass, and the rest is green, unless `cover` tells what is really there. Real mountains are higher and
 * steeper than made-up ones, and may have snow.
 */
export function landColor({ ground, lowestM, highestM }: Land, cover: Cover | undefined, east: number, north: number, height: number, up: number, color = new Color()): Color {
  if (!ground) {
    const dryOverM = Math.max(90, 0.8 * (highestM - lowestM));
    return color.copy(GREEN).lerp(DRY, part((height - lowestM - 15) / dryOverM)).lerp(ROCK, part((0.93 - up) / 0.08));
  }
  if (cover === "water" && !isWater(cover, up)) cover = "bare";
  const steep = part((0.85 - up) / 0.12);
  const known = cover && COVERS[cover];
  if (known) return color.copy(known).lerp(ROCK, cover === "water" || cover === "snow" ? 0 : cover === "trees" ? 0.3 * steep : 0.8 * steep);
  if (cover === "crops") {
    // Fields with straight edges, each with its own crop.
    const which = noise(7, Math.floor(east / FIELD_M) * 3.7 + 0.5, Math.floor((north + 0.3 * east) / FIELD_M) * 3.7 + 0.5);
    return color.copy(FIELDS[Math.min(FIELDS.length - 1, Math.floor((which * 0.8 + 0.5) * FIELDS.length) & 3)]!);
  }
  color.copy(GREEN).lerp(DRY, 0.8 * part((height - ground.treeLineM + 500) / 800));
  if (cover) return color.lerp(ROCK, steep);
  return color
    .lerp(ROCK, Math.max(steep, 0.7 * part((height - ground.treeLineM - 200) / 500)))
    .lerp(SNOW, part((height - ground.snowLineM + 100) / 300) * part((up - 0.6) / 0.15));
}
