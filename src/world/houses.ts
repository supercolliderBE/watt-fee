// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf, type Building } from "../core/route/building.ts";
import { noise } from "./random.ts";
import type { Region } from "./region.ts";
import type { Flat } from "./shapes.ts";

/** Parts of a country where houses are different from those of the region around them. */
export type Houses = Region
  | "meuse" | "brittany" | "normandy" | "alsace" | "southWestFrance" | "basque" | "pyrenees" | "northGermany" | "netherlands" | "ireland" | "denmark" | "iceland" | "andalusia" | "portugal";

/** How houses are built at a place. */
export function housesAt(region: Region, country: string | undefined, latitude: number, longitude: number): Houses {
  const isIn = (south: number, north: number, west: number, east: number) => latitude >= south && latitude < north && longitude >= west && longitude < east;
  switch (country) {
    case "Belgium": return isIn(50.35, 50.75, 4, 6.1) ? "meuse" : region; // also Namur, Huy and Liège; further south the Ardennes begin
    case "Netherlands": return "netherlands";
    case "France":
      if (isIn(47.4, 49.1, 7, 8.3)) return "alsace";
      if (isIn(47.2, 48.95, -5.5, -1.4)) return "brittany";
      if (isIn(48.4, 50, -2, 1.7)) return "normandy";
      if (region !== "france") return region;
      if (isIn(42, 43.7, -2, -0.7)) return "basque";
      return latitude < 43.25 ? "pyrenees" : latitude < 46 ? "southWestFrance" : region;
    case "Germany": return latitude > 52.3 ? "northGermany" : region;
    case "Denmark": return "denmark";
    case "Iceland": return region === "nordic" ? "iceland" : region;
    case "Ireland": return "ireland";
    case "Spain": return region === "spain" && latitude < 38.8 ? "andalusia" : region;
    case "Portugal": return region === "islands" ? region : "portugal";
    default: return region;
  }
}

const UNKNOWN_M = 5; // what the map says of a building without a known height: nearly all of them
const PER_FLOOR_M = 3.66; // how the map makes a height of a number of floors
const MOST_COUNTED = 20;
const ROOF_M = 3.5; // about, of a house that somebody measured
const FLOOR_M = 2.8;
const [SHED_M2, SMALL_M2, FLATS_M2, HALL_M2] = [40, 65, 260, 700];

/** Floors of a house on its own, on average. Everywhere else it is 1.7. */
const ALONE: Partial<Record<Houses, number>> = {
  alps: 2.3, ardennes: 1.9, meuse: 2, germany: 2, alsace: 2.2, italy: 2.1, southItaly: 2.2, northSpain: 2.1, spain: 1.8, andalusia: 1.6, england: 2, scotland: 1.4, ireland: 1.4, brittany: 1.5, normandy: 1.6,
  netherlands: 1.7, denmark: 1.2, iceland: 1.5, newEngland: 2, andes: 1.3, cape: 1.05, australia: 1.1, hawaii: 1.1, florida: 1.3, adobe: 1.1, arctic: 1.4, antarctic: 1, islands: 1.6, japan: 1.8,
};

/**
 * How many floors a building has. The map knows that of very few; for the others it follows from their size, whether they stand
 * in a row, and what is usual there. Houses beside each other are mostly as high as each other.
 */
export function floorsOf({ corners, heightM, isChurch, east, north }: Building & Flat, houses: Houses, isInRow: boolean, isInTown: boolean): number {
  const area = areaOf(corners);
  if (isChurch) return heightM !== UNKNOWN_M ? Math.max(1, Math.round((heightM - ROOF_M) / FLOOR_M)) : area < 120 ? 2 : area < 400 ? 3 : 4;
  if (heightM !== UNKNOWN_M) {
    const counted = Math.round(heightM / PER_FLOOR_M);
    if (counted >= 1 && counted <= MOST_COUNTED && Math.ceil(counted * PER_FLOOR_M) === heightM) return counted;
    return Math.max(1, Math.round((area < FLATS_M2 ? heightM - ROOF_M : heightM) / FLOOR_M));
  }
  if (area < SHED_M2) return 1;
  const street = noise(41, east / 60, north / 60); // from about -1 to 1
  const own = noise(42, east / 7, north / 7);
  const alone = ALONE[houses] ?? 1.7;
  if (area > HALL_M2) return isInTown ? 3 : 2;
  const usual = isInRow ? Math.max(alone, 1 + 0.55 * alone) + (isInTown ? 0.75 : 0.15) : area > FLATS_M2 && isInTown ? 3 : alone - (area < SMALL_M2 ? 0.5 : 0);
  return Math.max(1, Math.min(isInRow || isInTown ? 4 : 3, Math.round(usual + 0.45 * street + (isInRow ? 0.35 : 0.6) * own)));
}
