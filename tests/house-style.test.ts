// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { countryAt } from "../src/adapters/places/country.ts";
import { styleOf } from "../src/render/house-style.ts";
import { villageShape } from "../src/render/village.ts";
import { climateAt } from "../src/world/climate.ts";
import { regionAt, type Region } from "../src/world/region.ts";
import type { PlacedBuilding } from "../src/world/village.ts";
import { FAMOUS_ROADS } from "../tools/famous-roads.ts";

const PLACES: Record<string, Region> = {
  sylt: "germany", "north-cape": "nordic", hana: "hawaii", "florida-keys": "florida", "belgian-coast": "flanders", amalfi: "southItaly", adventdalen: "arctic", mcmurdo: "antarctic",
  haleakala: "hawaii", kilauea: "hawaii", grimsel: "alps", "alpe-dhuez": "alps", stelvio: "alps", vrsic: "alps", muur: "flanders", arenberg: "flanders", huy: "ardennes", ventoux: "provence", tourmalet: "france",
  kandel: "germany", rossfeld: "alps", vesuvius: "southItaly", etna: "southItaly", "sa-calobra": "islands", teide: "islands", angliru: "northSpain", "sierra-nevada": "spain", "box-hill": "england", "bealach-na-ba": "scotland",
  trollstigen: "nordic", hakone: "japan", letras: "andes", "chapmans-peak": "cape", "falls-creek": "australia", "mount-lemmon": "adobe", "pikes-peak": "rockies", "mount-washington": "newEngland",
};

test("houses are built as in the region of the road", () => {
  const roads = Object.fromEntries(Object.values(FAMOUS_ROADS).flat().map((road) => [road.id, road.from]));
  for (const [id, region] of Object.entries(PLACES)) {
    const place = roads[id]!;
    expect(regionAt(countryAt(...place), ...place, climateAt(...place)), id).toBe(region);
  }
});

const REGIONS: Region[] = [...new Set(Object.values(PLACES)), "italy", "elsewhere"];
test.each(REGIONS)("the photographs of houses in %s are there", (region) => {
  for (const name of Object.values(styleOf(region).photos)) {
    const file = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    expect(existsSync(`src/render/houses/${file}.webp`), file).toBe(true);
  }
});

const building = (east: number, long: number, deep: number, heightM: number, isChurch = false): PlacedBuilding & { height: number; lowestM: number; isCity: boolean } => ({
  corners: [{ east, north: 10 }, { east: east + long, north: 10 }, { east: east + long, north: 10 + deep }, { east, north: 10 + deep }],
  east: east + long / 2, north: 10 + deep / 2, radiusM: long, road: { east, north: 0 }, heightM, isChurch, height: 0, lowestM: -1, isCity: false,
});

test.each(REGIONS)("every building in %s stays on its own land, and above it", (region) => {
  for (let i = 0; i < 40; i++) {
    const [long, deep] = [5 + (i % 7) * 2.3, 4 + (i % 5) * 1.7];
    const places = villageShape([building(i * 31, long, deep, 4 + (i % 4) * 3, i % 10 === 0)], styleOf(region)).getAttribute("position");
    expect(places.count).toBeGreaterThan(30);
    for (let k = 0; k < places.count; k++) {
      const [x, y, z] = [places.getX(k) - i * 31, places.getY(k), -places.getZ(k) - 10];
      expect(Number.isFinite(x + y + z)).toBe(true);
      expect(x).toBeGreaterThan(-1.6);
      expect(x).toBeLessThan(long + 1.6);
      expect(z).toBeGreaterThan(-1.6);
      expect(z).toBeLessThan(deep + 1.6);
      expect(y).toBeGreaterThanOrEqual(-1.51);
    }
  }
});
