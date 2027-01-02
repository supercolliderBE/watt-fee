// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { countryAt } from "../src/adapters/places/country.ts";
import { styleOf } from "../src/render/house-style.ts";
import { villageShape } from "../src/render/village.ts";
import { climateAt } from "../src/world/climate.ts";
import { regionAt, type Region } from "../src/world/region.ts";
import { floorsOf, housesAt, type Houses } from "../src/world/houses.ts";
import type { Flat } from "../src/world/shapes.ts";
import { Village, type PlacedBuilding } from "../src/world/village.ts";
import { Road } from "../src/core/route/route.ts";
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

const REGIONS: Houses[] = [...new Set(Object.values(PLACES)), "italy", "elsewhere", "meuse", "brittany", "normandy", "alsace", "southWestFrance", "basque", "pyrenees", "northGermany", "netherlands", "ireland", "denmark", "iceland", "andalusia", "portugal"];
test.each(REGIONS)("the photographs of houses in %s are there", (region) => {
  for (const name of Object.values(styleOf(region).photos)) {
    const file = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    expect(existsSync(`src/render/houses/${file}.webp`), file).toBe(true);
  }
});

const building = (east: number, long: number, deep: number, heightM: number, isChurch = false, joins: Flat[] = []) => ({
  corners: [{ east, north: 10 }, { east: east + long, north: 10 }, { east: east + long, north: 10 + deep }, { east, north: 10 + deep }],
  east: east + long / 2, north: 10 + deep / 2, radiusM: long, road: { east, north: 0 }, heightM, isChurch, height: 0, lowestM: -1, isCity: false, floors: Math.max(1, Math.round(heightM / 4)), joins,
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

test("parts of a country have houses of their own", () => {
  const at = (latitude: number, longitude: number) => {
    const country = countryAt(latitude, longitude);
    return housesAt(regionAt(country, latitude, longitude, climateAt(latitude, longitude)), country, latitude, longitude);
  };
  expect(at(50.515, 5.243)).toBe("meuse"); // Huy
  expect(at(50.0, 5.72)).toBe("ardennes"); // Bastogne
  expect(at(50.78, 3.88)).toBe("flanders");
  expect(at(48.08, 7.36)).toBe("alsace"); // Colmar
  expect(at(48.1, -3.5)).toBe("brittany");
  expect(at(44.9, 0.5)).toBe("southWestFrance");
  expect(at(53.27, -9.05)).toBe("ireland"); // Galway
  expect(at(38.72, -9.14)).toBe("portugal"); // Lisbon
});

const place = (east: number, long: number, deep: number, heightM: number, isChurch = false): PlacedBuilding => building(east, long, deep, heightM, isChurch);

test("what the map knows of a height counts, and the rest gets what is usual", () => {
  for (const [heightM, floors] of [[4, 1], [8, 2], [11, 3], [15, 4], [22, 6]] as const) expect(floorsOf(place(0, 12, 10, heightM), "france", false, false)).toBe(floors);
  const average = (houses: Houses, isInRow: boolean, isInTown: boolean) => Array.from({ length: 300 }, (_, i) => floorsOf(place(i * 37, 7, 11, 5), houses, isInRow, isInTown)).reduce((a, b) => a + b) / 300;
  expect(average("meuse", true, false)).toBeGreaterThan(1.9);
  expect(average("meuse", true, true)).toBeGreaterThan(2.5);
  expect(average("cape", false, false)).toBeLessThan(1.3);
  expect(floorsOf(place(0, 5, 5, 5), "meuse", false, false)).toBe(1); // a shed
});

test("houses in a row share their walls, and their roof goes along the row", () => {
  const road = new Road(Array.from({ length: 11 }, (_, i): [number, number, number] => [i * 20, 0, 0]), false);
  const row = [0, 1, 2].map((i) => ({ corners: [[0, 8], [6, 8], [6, 19], [0, 19]].map(([x, y]) => ({ east: 60 + i * 6 + x!, north: y! })), heightM: 5, isChurch: false }));
  const village = new Village([...row, { ...row[0]!, corners: row[0]!.corners.map(({ east, north }) => ({ east: east + 60, north })) }], road, 1000);
  const joins = village.buildings(0).map((one) => village.joinsOf(one).length);
  expect(joins).toEqual([1, 2, 1, 0]);
  // The highest places of the one in the middle go from one neighbour to the other, and not past them.
  const middle = { ...building(0, 6, 11, 8), joins: [{ east: 0, north: 15.5 }, { east: 6, north: 15.5 }] };
  const places = villageShape([middle], { ...styleOf("meuse"), chimneys: "none" }).getAttribute("position");
  const all = Array.from({ length: places.count }, (_, k) => [places.getX(k), places.getY(k)] as const);
  const topM = Math.max(...all.map(([, y]) => y));
  const ridge = all.filter(([, y]) => y > topM - 0.05).map(([x]) => x);
  expect(Math.min(...ridge)).toBeCloseTo(0, 1);
  expect(Math.max(...ridge)).toBeCloseTo(6, 1);
});
