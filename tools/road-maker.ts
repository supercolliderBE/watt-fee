// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes a route of a line over the open map. Used by make-routes.ts and make-tour.ts.
import { inflateSync } from "node:zlib";
import { countryAt, flagAt } from "../src/adapters/places/country.ts";
import { heightsOf, TerrainTiles } from "../src/adapters/terrain/terrain-tiles.ts";
import type { RouteSummary } from "../src/core/route/collection.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { toMetres } from "../src/core/route/location.ts";
import { Road, type Route } from "../src/core/route/route.ts";
import { surfacesAlong, type Surface, type SurfaceList } from "../src/core/route/surface.ts";
import { routeFromTrack } from "../src/core/route/track.ts";

export type Place = [latitude: number, longitude: number];
/** `isBuilt` marks what follows a place on a bridge or in a tunnel. */
export type RoadLine = { place: Place; isBuilt: boolean }[];
export interface Way { tags: Record<string, string>; geometry: { lat: number; lon: number }[] }

const MAP = "https://overpass.private.coffee/api/interpreter";
export const STEP_M = 10;
const SMOOTH_M = 300; // the map measures the hillside, not the road, so single heights are rough
const TOP_M = 1500; // the last part of the road, over which a wrong height of the top is put right; longer for a large error
const STEEPEST = 0.13; // these roads are hardly ever steeper; more is an error of the map

export const metres = (a: Place, b: Place) => Math.hypot((a[0] - b[0]) * 111_195, (a[1] - b[1]) * 111_195 * Math.cos((a[0] * Math.PI) / 180));

export const isBuilt = (tags: Way["tags"]) => (tags.bridge ?? "no") !== "no" || (tags.tunnel ?? "no") !== "no";

const COBBLES = /^(sett|cobblestone|unhewn_cobblestone)/;
const GRAVEL = /^(unpaved|gravel|fine_gravel|compacted|pebblestone|dirt|earth|ground|mud|sand|grass|rock)$/;

export function surfaceOf({ surface = "", highway, tracktype }: Way["tags"]): Surface {
  if (COBBLES.test(surface)) return "cobbles";
  return GRAVEL.test(surface) || (!surface && highway === "track" && tracktype !== "grade1") ? "gravel" : "tarmac";
}

/** What the road of a route is made of, from the ways that it was made of. */
export function surfacesOf({ location, segments }: Route, ways: Way[]): SurfaceList {
  const { points, isLoop } = segments[0]!;
  return surfacesAlong(new Road(points, isLoop).drawn, ways.map(({ tags, geometry }) => ({ surface: surfaceOf(tags), line: geometry.map(({ lat, lon }) => toMetres(location!, lat, lon)) })));
}

/** Asks for roads. `which` chooses them, in the language of the map service, which is often away for some minutes. */
export async function askRoads(which: string, tries = 4): Promise<Way[]> {
  const query = `[out:json][timeout:90];(${which});out tags geom;`;
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(MAP, { method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "cycling-route-maker" }, signal: AbortSignal.timeout(120_000) }).catch(() => undefined);
    if (answer?.ok) {
      // With a remark, it ran out of time, and the answer is not complete.
      const { elements, remark } = (await answer.json().catch(() => ({ remark: "broken" }))) as { elements: Way[]; remark?: string };
      if (!remark) return elements;
    }
    if (attempt === tries) throw new Error(`The map answered ${answer?.status}`);
    await new Promise((resolve) => setTimeout(resolve, 30_000)); // it is free and shared, so wait
  }
}

/** Reads a picture of the kind that the terrain service has: PNG, with 8 bits for each of red, green and blue. */
function readPng(file: Buffer): Uint8ClampedArray {
  const parts: Buffer[] = [];
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    const kind = file.toString("latin1", at + 4, at + 8);
    if (kind === "IHDR" && (file.readUInt32BE(at + 8) !== 256 || file[at + 16] !== 8 || file[at + 17] !== 2)) throw new Error("Another kind of picture");
    if (kind === "IDAT") parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  }
  const data = inflateSync(Buffer.concat(parts));
  const line = 256 * 3;
  const rows = new Uint8Array(256 * line);
  const pixels = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) {
    const filter = data[y * (line + 1)];
    for (let i = 0; i < line; i++) {
      const left = i < 3 ? 0 : rows[y * line + i - 3]!;
      const up = y === 0 ? 0 : rows[(y - 1) * line + i]!;
      const corner = i < 3 || y === 0 ? 0 : rows[(y - 1) * line + i - 3]!;
      const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
      const guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter!]!;
      rows[y * line + i] = data[y * (line + 1) + 1 + i]! + guess;
      pixels[(y * 256 + Math.floor(i / 3)) * 4 + (i % 3)] = rows[y * line + i]!;
    }
  }
  return pixels;
}

const loadTile = async (url: string) => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`The terrain service answered ${answer.status}`);
  return heightsOf(readPng(Buffer.from(await answer.arrayBuffer())));
};

/** Fits a slope through the heights around each place. */
function smooth(heights: number[], smoothM: number): number[] {
  const reach = smoothM / STEP_M;
  return heights.map((_, i) => {
    let [weights, sumX, sumY, sumXX, sumXY] = [0, 0, 0, 0, 0];
    for (let k = Math.max(0, i - reach); k <= Math.min(heights.length - 1, i + reach); k++) {
      const x = k - i;
      const weight = 1 - Math.abs(x) / (reach + 1);
      weights += weight; sumX += weight * x; sumY += weight * heights[k]!; sumXX += weight * x * x; sumXY += weight * x * heights[k]!;
    }
    return (sumY * sumXX - sumX * sumXY) / (weights * sumXX - sumX ** 2);
  });
}

/** Takes away what is too steep, and spreads it over the rest, so that both ends keep their height. */
function limit(heights: number[], steepest: number): number[] {
  const most = steepest * STEP_M;
  let rises = heights.slice(1).map((height, i) => height - heights[i]!);
  for (let round = 0; round < 50; round++) {
    const limited = rises.map((rise) => Math.max(-most, Math.min(most, rise)));
    const left = rises.reduce((sum, rise, i) => sum + rise - limited[i]!, 0);
    const room = limited.map((rise) => (left > 0 ? most - rise : rise + most));
    const allRoom = room.reduce((a, b) => a + b);
    rises = limited.map((rise, i) => rise + (left * room[i]!) / allRoom);
  }
  let height = heights[0]!;
  return [height, ...rises.map((rise) => (height += rise))];
}

/** Gives places on the same road the same height: in a race that does laps, each lap would otherwise differ a little. */
function agree(heights: number[], line: RoadLine): number[] {
  const cell = ([latitude, longitude]: Place, x = 0, y = 0) => `${Math.floor(latitude * 5000) + y} ${Math.floor(longitude * 3500) + x}`; // about 22 m
  const cells = new Map<string, number[]>();
  line.forEach(({ place }, i) => cells.set(cell(place), [...(cells.get(cell(place)) ?? []), i]));
  return heights.map((height, i) => {
    const { place } = line[i]!;
    const same = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => cells.get(cell(place, x, y)) ?? []))
      .filter((k) => k === i || (Math.abs(k - i) > 30 && metres(line[k]!.place, place) < 15 && Math.abs(heights[k]! - height) < 6));
    return same.reduce((sum, k) => sum + heights[k]!, 0) / same.length;
  });
}

/** Gives a line its heights, and makes a route of it. `topM` is the known height of its end. By the sea, the map can be a few metres too low: `lowestM` keeps the road dry. */
export async function makeRoute(way: RoadLine, name: string, id: string, { topM, steepest = STEEPEST, smoothM = SMOOTH_M, lowestM = -Infinity }: { topM?: number | undefined; steepest?: number | undefined; smoothM?: number | undefined; lowestM?: number | undefined }) {
  const even: RoadLine = [];
  let ahead = 0;
  way.slice(1).forEach(({ place: b }, i) => {
    const { place: a, isBuilt } = way[i]!;
    const lengthM = metres(a, b);
    for (; ahead < lengthM; ahead += STEP_M) {
      const part = ahead / lengthM;
      even.push({ place: [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part], isBuilt });
    }
    ahead -= lengthM;
  });
  const location = { latitude: way[0]!.place[0], longitude: way[0]!.place[1], middleLatitude: (way[0]!.place[0] + way.at(-1)!.place[0]) / 2 };
  const map = await TerrainTiles.around(location, even.map(({ place }) => toMetres(location, ...place)), () => {}, loadTile);
  const rough = even.map(({ place }) => Math.max(lowestM, map.heightAt(...place)));
  // On a bridge and in a tunnel, the road goes straight from one end to the other.
  let builtM = 0;
  for (let i = 0; i < even.length; i++) {
    if (!even[i]!.isBuilt) continue;
    let end = i;
    while (end < even.length - 1 && even[end]!.isBuilt) end++;
    const start = Math.max(0, i - 1);
    for (let k = i; k < end; k++) rough[k] = rough[start]! + ((rough[end]! - rough[start]!) * (k - start)) / (end - start);
    builtM += (end - i) * STEP_M;
    i = end;
  }
  const smoothed = smooth(rough, smoothM);
  const missingM = topM === undefined ? 0 : topM - smoothed.at(-1)!;
  const spreadM = Math.max(TOP_M, Math.abs(missingM) * 100); // changes the gradient by 1 % at most
  const wanted = limit(smoothed.map((height, i) => height + missingM * Math.max(0, 1 - ((even.length - 1 - i) * STEP_M) / spreadM)), steepest);
  let heights = wanted;
  for (let round = 0; round < 6; round++) heights = smooth(agree(heights, even), 50);
  heights = agree(heights, even).map((height) => Math.max(lowestM, height));
  const { route } = routeFromTrack(even.map(({ place }, i) => ({ latitude: place[0], longitude: place[1], heightM: heights[i]! })), name, id, 1);
  route.location = { ...route.location!, latitude: Number(route.location!.latitude.toFixed(7)), longitude: Number(route.location!.longitude.toFixed(7)) };
  Object.assign(route.location, { country: countryAt(...way[0]!.place), flag: flagAt(...way[0]!.place) });
  // Where a hairpin nearly touches itself, making the route can leave one short step that is far too steep.
  const { points } = route.segments[0]!;
  limit(points.map(([, , height]) => height), steepest + 0.02).forEach((height, i) => (points[i]![2] = Math.round(height * 10) / 10));
  return { route, even, heights, builtM, mapTopM: smoothed.at(-1)! };
}

const HEIGHTS = 250; // enough for the small drawing in the menu

/** What the menu shows of a route. */
export function summaryOfRoute({ id, name, segments }: Route): RouteSummary {
  const road = new Road(segments[0]!.points, segments[0]!.isLoop);
  const heights = Array.from({ length: HEIGHTS + 1 }, (_, i) => Math.round(road.at((i / HEIGHTS) * road.lengthM).height));
  return { id, name, lengthM: Math.round(road.lengthM), climbM: Math.round(new Elevation(road).climbPerLapM), heights };
}
