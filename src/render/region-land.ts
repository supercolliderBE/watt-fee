// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";
import type { Region } from "../world/region.ts";

/** What the land of a region is made of. */
interface LandStyle {
  /** Steep and bare places, and loose stones. */
  rock?: number;
  /** Earth, where it shows: times this much red, green and blue. */
  soil?: readonly [number, number, number];
  /** What grows on open land above the fields, such as heather, and between which heights it takes over from meadow. */
  moor?: { colors: readonly [number, number]; fromM: number; fullM: number };
}

const RED_EARTH = [1.45, 0.86, 0.6] as const;
const USUAL_ROCK = 0x8d8578;
const STYLES: Partial<Record<Region, LandStyle>> = {
  alps: { rock: 0x98958d }, // grey limestone and granite
  provence: { rock: 0xc9c0ab, soil: [1.35, 0.95, 0.72] }, // nearly white
  italy: { rock: 0xbab09b, soil: [1.3, 0.95, 0.72] },
  southItaly: { rock: 0xb3a791, soil: [1.3, 0.92, 0.7] },
  spain: { rock: 0xb0997b, soil: RED_EARTH },
  northSpain: { rock: 0xa8a397 },
  islands: { rock: 0xb39a7c, soil: RED_EARTH },
  england: { rock: 0x9c978a, moor: { colors: [0x77604f, 0x94905a], fromM: 220, fullM: 420 } },
  scotland: { rock: 0x6e6b68, soil: [0.62, 0.58, 0.58], moor: { colors: [0x7f4c66, 0x77794a], fromM: 15, fullM: 190 } }, // heather, yellow grass and peat
  ardennes: { rock: 0x77756f, moor: { colors: [0x8d7f56, 0xa39a5f], fromM: 560, fullM: 680 } }, // the High Fens
  nordic: { rock: 0x777879, moor: { colors: [0x7d6442, 0x8c8a4c], fromM: 250, fullM: 800 } },
  japan: { rock: 0x6c6761, soil: [0.75, 0.66, 0.58] }, // dark, from volcanoes
  andes: { rock: 0x7b7165, soil: [1.3, 0.85, 0.62], moor: { colors: [0xa8924f, 0x8f8848], fromM: 2900, fullM: 3300 } }, // the high grass of the páramo
  cape: { rock: 0xa9957c, soil: [1.3, 0.95, 0.72], moor: { colors: [0x7f7f55, 0x9a8a5c], fromM: 60, fullM: 300 } }, // fynbos
  australia: { rock: 0x988670, soil: [1.35, 0.9, 0.66], moor: { colors: [0xb3a262, 0x9fa05a], fromM: -50, fullM: 50 } }, // dry grass
  hawaii: { rock: 0x4d4542, soil: [1.55, 0.72, 0.46] },
  rockies: { rock: 0xb0907b, soil: [1.3, 0.92, 0.74] }, // pink granite
  newEngland: { rock: 0x85827d },
  adobe: { rock: 0xb5775a, soil: RED_EARTH },
};

const USUAL: LandStyle = {};
export const landStyleOf = (region: Region): LandStyle => STYLES[region] ?? USUAL;
const rocks = new Map<Region, Color>();
export function rockOf(region: Region): Color {
  const known = rocks.get(region);
  if (known) return known;
  const color = new Color(landStyleOf(region).rock ?? USUAL_ROCK);
  rocks.set(region, color);
  return color;
}
/** The same as a colour to multiply the usual one with, for loose stones. */
export const rockTint = (region: Region): Color => {
  const [own, usual] = [rockOf(region), new Color(USUAL_ROCK)];
  return new Color(own.r / usual.r, own.g / usual.g, own.b / usual.b);
};
/** For shaders. */
export const soilOf = (region: Region): string => `vec3(${(landStyleOf(region).soil ?? [1, 1, 1]).map((part) => part.toFixed(3)).join(", ")})`;
