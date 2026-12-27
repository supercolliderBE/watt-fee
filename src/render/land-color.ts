// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";
import type { Land } from "../world/land.ts";

const [GREEN, DRY, ROCK, SNOW] = [new Color(0x74984a), new Color(0xa89a58), new Color(0x8d8578), new Color(0xf1f5f8)];
const part = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The colour of land at a height, and `up`: 1 if it is level, less if it is steep. Steep land is rock, high land
 * is dry grass, and the rest is green. Real mountains are higher and steeper than made-up ones, and may have snow.
 */
export function landColor({ ground, lowestM, highestM }: Land, height: number, up: number, color = new Color()): Color {
  if (!ground) {
    const dryOverM = Math.max(90, 0.8 * (highestM - lowestM));
    return color.copy(GREEN).lerp(DRY, part((height - lowestM - 15) / dryOverM)).lerp(ROCK, part((0.93 - up) / 0.08));
  }
  return color.copy(GREEN)
    .lerp(DRY, 0.8 * part((height - ground.treeLineM + 500) / 800))
    .lerp(ROCK, Math.max(part((0.85 - up) / 0.12), 0.7 * part((height - ground.treeLineM - 200) / 500)))
    .lerp(SNOW, part((height - ground.snowLineM + 100) / 300) * part((up - 0.6) / 0.15));
}
