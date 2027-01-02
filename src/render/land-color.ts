// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";
import type { Cover } from "../core/route/location.ts";
import type { Land } from "../world/land.ts";
import { limestoneAt } from "../world/burren.ts";
import { noise } from "../world/random.ts";
import type { Climate } from "../world/climate.ts";
import type { Crop } from "../world/fields.ts";
import { FIELD_COLORS } from "./crop-plants.ts";
import { landStyleOf, rockOf } from "./region-land.ts";

const [GREEN, DRY, SNOW] = [new Color(0x74984a), new Color(0xa89a58), new Color(0xf1f5f8)];
const FIELDS = Object.fromEntries(Object.entries(FIELD_COLORS).map(([crop, color]) => [crop, new Color(color)])) as Record<Crop, Color>;
/** The other covers. Water gets its look from the material. */
const COVERS: Partial<Record<Cover, Color>> = {
  trees: new Color(0x4c6b34), shrubs: new Color(0x8b8f50), buildings: new Color(0x8f9470), bare: new Color(0xbfb8a8),
  snow: SNOW, water: new Color(0x4f7f95), wetland: new Color(0x6f8248), moss: new Color(0x8c9160), paved: new Color(0xaaa59b),
};
/** Cold lava, and which part of each cover it colours. */
export const BASALT = new Color(0x2b2829);
const BLACK_PART: Record<Cover, number> = { bare: 0.92, moss: 0.6, shrubs: 0.4, grass: 0.35, trees: 0.12, snow: 0.1, wetland: 0, water: 0, buildings: 0, crops: 0, paved: 0 };
/** The colour of the land in a climate, and how much of it comes on each cover. Without a map of covers, it counts as grass. */
const CLIMATES: Record<Climate, { color: Color; on: Partial<Record<Cover, number>> } | undefined> = {
  temperate: undefined,
  tropical: { color: new Color(0x4a7c38), on: { grass: 0.6, shrubs: 0.7, trees: 0.5, crops: 0.3, moss: 0.5, wetland: 0.4, buildings: 0.4 } },
  mediterranean: { color: new Color(0xb8a262), on: { grass: 0.7, shrubs: 0.55, trees: 0.4, crops: 0.45, moss: 0.4, buildings: 0.5 } },
  dry: { color: new Color(0xc2a27a), on: { grass: 0.95, shrubs: 0.9, trees: 0.8, crops: 0.5, moss: 0.7, buildings: 0.9, bare: 0.8 } },
  northern: { color: new Color(0x76803f), on: { grass: 0.5, shrubs: 0.6, trees: 0.4, moss: 0.4 } },
  arctic: { color: new Color(0x857a5e), on: { grass: 0.75, shrubs: 0.7, trees: 0.9, moss: 0.6, bare: 0.4, wetland: 0.5, buildings: 0.7 } },
  antarctic: { color: new Color(0x5c5550), on: { bare: 0.85, grass: 0.9 } },
};
/** How much of each cover moor takes over. */
const MOOR_PART: Partial<Record<Cover, number>> = { grass: 0.72, shrubs: 0.75, moss: 0.6, wetland: 0.45, trees: 0.25 };
const [MIXED, SECOND] = [new Color(), new Color()];
/** In a town, grass is mown and gets water. */
const LAWN = new Color(0x7d9a4c);
const THIN_GRASS = new Color(0x7f8648);
/** Water is level. Where the map has it on a slope, a satellite saw a dark shadow. */
export const isWater = (cover: Cover | undefined, up: number): boolean => cover === "water" && up > 0.97;
const part = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The colour of land at a place, and `up`: 1 if it is level, less if it is steep. Steep land is rock, high land
 * is dry grass, and the rest is green, unless `cover` tells what is really there. Real mountains are higher and
 * steeper than made-up ones, and may have snow.
 */
function usualColor(land: Land, cover: Cover | undefined, east: number, north: number, height: number, up: number, color: Color): Color {
  const { ground, lowestM, highestM, region } = land;
  const ROCK = rockOf(region);
  if (!ground) {
    const dryOverM = Math.max(90, 0.8 * (highestM - lowestM));
    return color.copy(GREEN).lerp(DRY, part((height - lowestM - 15) / dryOverM)).lerp(ROCK, part((0.93 - up) / 0.08));
  }
  if (cover === "water" && !isWater(cover, up)) cover = "bare";
  const steep = part((0.85 - up) / 0.12);
  const known = cover && COVERS[cover];
  if (known) return color.copy(known).lerp(ROCK, cover === "water" || cover === "snow" ? 0 : cover === "trees" ? 0.3 * steep : 0.8 * steep);
  if (cover === "crops") {
    return color.copy(FIELDS[land.fieldAt(east, north) ?? "hay"]);
  }
  color.copy(GREEN).lerp(DRY, 0.8 * part((height - ground.treeLineM + 500) / 800));
  if (cover) return color.lerp(ROCK, steep);
  return color
    .lerp(ROCK, Math.max(steep, 0.7 * part((height - ground.treeLineM - 200) / 500)))
    .lerp(SNOW, part((height - ground.snowLineM + 100) / 300) * part((up - 0.6) / 0.15));
}

/** What land is made of, for the material: 1 for water, 0 for land, and down to -1 for hot lava, or for bare limestone. */
export function landKind({ volcano, hasLimestone }: Land, cover: Cover | undefined, east: number, north: number, height: number, up: number, cellM?: number): number {
  return isWater(cover, up) ? 1 : hasLimestone ? -limestoneAt(east, north, height, cover) : -(volcano?.heatAt(east, north, cellM) ?? 0);
}

/** The colour of land at a place. On a volcano, what is bare is black from old lava, and so is the ground beside lava that still flows. */
export function landColor(land: Land, cover: Cover | undefined, east: number, north: number, height: number, up: number, color = new Color()): Color {
  if (cover === "grass" && land.isMown(east, north)) {
    // Outside towns, most lawns in dry countries get little water.
    const dry = land.town.has(east, north) ? undefined : land.ground && CLIMATES[land.ground.climate];
    return dry ? color.copy(LAWN).lerp(dry.color, 0.6 * (dry.on.grass ?? 0)) : color.copy(LAWN);
  }
  usualColor(land, cover, east, north, height, up, color);
  const { volcano, ground } = land;
  // Between limestone the grass is thin, and paler than in a meadow.
  if (land.hasLimestone && cover !== "water") return color.lerp(THIN_GRASS, 0.62);
  const climate = ground && CLIMATES[ground.climate];
  // A field has the colour of its crop, also where the grass beside it is dry.
  const strength = cover === "crops" && land.fieldAt(east, north) ? 0 : climate?.on[cover ?? "grass"];
  // Higher up it is cooler, and rains more.
  if (climate && strength) color.lerp(climate.color, strength * (1 - 0.6 * part(height / ground.treeLineM)));
  const { moor } = landStyleOf(land.region);
  const open = moor && ground && MOOR_PART[cover ?? "grass"];
  if (open) {
    const patches = 0.5 + 0.7 * noise(21, east / 85, north / 85) + 0.45 * noise(22, east / 26, north / 26);
    const from = part((height - moor.fromM) / (moor.fullM - moor.fromM) + 0.35 * noise(23, east / 210, north / 210));
    color.lerp(MIXED.set(moor.colors[0]).lerp(SECOND.set(moor.colors[1]), part(patches)), open * from * (1 - part((0.85 - up) / 0.12)));
  }
  if (!volcano || cover === "water") return color;
  return color.lerp(BASALT, Math.max(BLACK_PART[cover ?? "bare"] * volcano.blackAt(east, north), part(5 * volcano.heatAt(east, north))));
}
