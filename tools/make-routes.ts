// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the famous routes that come with the game, from open maps: node tools/make-routes.ts [id]
// The road comes from OpenStreetMap and the heights from Terrain Tiles. Only needed to add or change a route.
import { writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { heightsOf, TerrainTiles } from "../src/adapters/terrain/terrain-tiles.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { toMetres } from "../src/core/route/location.ts";
import { Road } from "../src/core/route/route.ts";
import { routeFromTrack } from "../src/core/route/track.ts";

type Place = [latitude: number, longitude: number];
/** `topM` is the known height of the end: the map makes sharp summits too low. `road` is the number or name of the road on the map. Other roads are only used where that one does not go. */
const ROUTES: { id: string; name: string; from: Place; to: Place; road: RegExp; topM?: number }[] = [
  { id: "stelvio", name: "Stelvio Pass", from: [46.618, 10.59], to: [46.5286, 10.453], road: /^SS38$/, topM: 2757 },
  { id: "alpe-dhuez", name: "Alpe d'Huez", from: [45.0585, 6.0345], to: [45.092, 6.069], road: /^D ?211$/ },
  { id: "ventoux", name: "Mont Ventoux", from: [44.124, 5.18], to: [44.1736, 5.2786], road: /^D ?974( G)?$/, topM: 1909 },
  { id: "tourmalet", name: "Col du Tourmalet", from: [42.872, -0.003], to: [42.9083, 0.1451], road: /^D ?918$/, topM: 2115 },
  { id: "grossglockner", name: "Grossglockner High Alpine Road", from: [47.284, 12.823], to: [47.1168, 12.8239], road: /^(Großglockner Hochalpenstraße|Glocknerstraße)$/, topM: 2428 },
];
const MAP = "https://overpass-api.de/api/interpreter";
const ROADS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian";
const AROUND = 0.05; // degrees around both ends
const STEP_M = 10;
const SMOOTH_M = 300; // the map measures the hillside, not the road, so single heights are rough

const TOP_M = 1500; // the last part of the road, over which a wrong height of the top is put right
const STEEPEST = 0.13; // these roads are hardly ever steeper; more is an error of the map

interface Way { tags: Record<string, string>; geometry: { lat: number; lon: number }[] }

async function roadsAround(from: Place, to: Place): Promise<Way[]> {
  const box = [Math.min(from[0], to[0]) - AROUND, Math.min(from[1], to[1]) - AROUND, Math.max(from[0], to[0]) + AROUND, Math.max(from[1], to[1]) + AROUND];
  const query = `[out:json][timeout:90];way["highway"~"^(${ROADS})$"](${box.join(",")});out tags geom;`;
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(MAP, { method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "cycling-route-maker" } });
    if (answer.ok) return ((await answer.json()) as { elements: Way[] }).elements;
    if (attempt === 4) throw new Error(`The map answered ${answer.status}`);
    await new Promise((resolve) => setTimeout(resolve, 30_000)); // it is free and shared, so wait
  }
}

const metres = (a: Place, b: Place) => Math.hypot((a[0] - b[0]) * 111_195, (a[1] - b[1]) * 111_195 * Math.cos((a[0] * Math.PI) / 180));

/** The shortest way over the roads. `isBuilt` marks what follows a place on a bridge or in a tunnel. */
function findWay(ways: Way[], from: Place, to: Place, road: RegExp): { place: Place; isBuilt: boolean }[] {
  const places = new Map<string, { place: Place; next: { key: string; cost: number; isBuilt: boolean; isRoad: boolean }[] }>();
  for (const { tags, geometry } of ways) {
    const isRoad = [...(tags.ref ?? "").split(/\s*;\s*/), tags.name ?? ""].some((name) => road.test(name));
    const slower = isRoad ? 1 : 4;
    const isBuilt = (tags.bridge ?? "no") !== "no" || (tags.tunnel ?? "no") !== "no";
    const isRound = tags.junction === "roundabout";
    const nodes = geometry.map(({ lat, lon }) => {
      const key = `${lat} ${lon}`;
      const node = places.get(key) ?? { place: [lat, lon] as Place, next: [] };
      places.set(key, node);
      return { key, node };
    });
    for (let i = 1; i < nodes.length; i++) {
      const [a, b] = [nodes[i - 1]!, nodes[i]!];
      const cost = metres(a.node.place, b.node.place) * slower;
      if (tags.oneway !== "-1") a.node.next.push({ key: b.key, cost, isBuilt, isRoad });
      if (!isRound && tags.oneway !== "yes") b.node.next.push({ key: a.key, cost, isBuilt, isRoad });
    }
  }
  // Both ends lie on the road itself, not on a path or a drive close to it.
  const onRoad = [...places].filter(([, { next }]) => next.some(({ isRoad }) => isRoad));
  const nearest = (wanted: Place) => onRoad.reduce((a, b) => (metres(b[1].place, wanted) < metres(a[1].place, wanted) ? b : a))[0];
  const [start, end] = [nearest(from), nearest(to)];
  const best = new Map([[start, { cost: 0, before: "", isBuilt: false }]]);
  const open = new Map([[start, 0]]);
  while (open.size > 0) {
    const [key, cost] = [...open].reduce((a, b) => (b[1] < a[1] ? b : a));
    open.delete(key);
    if (key === end) break;
    for (const next of places.get(key)!.next) {
      const total = cost + next.cost;
      if (total >= (best.get(next.key)?.cost ?? Infinity)) continue;
      best.set(next.key, { cost: total, before: key, isBuilt: next.isBuilt });
      open.set(next.key, total);
    }
  }
  const way: { place: Place; isBuilt: boolean }[] = [];
  if (!best.has(end)) throw new Error("No way was found over these roads");
  let isBuilt = false;
  for (let key = end; key; key = best.get(key)!.before) {
    way.push({ place: places.get(key)!.place, isBuilt });
    isBuilt = best.get(key)!.isBuilt;
  }
  return way.reverse();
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
function smooth(heights: number[]): number[] {
  const reach = SMOOTH_M / STEP_M;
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
function limit(heights: number[]): number[] {
  const most = STEEPEST * STEP_M;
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

for (const { id, name, from, to, topM, road: roadName } of ROUTES) {
  if (process.argv[2] && process.argv[2] !== id) continue;
  const way = findWay(await roadsAround(from, to), from, to, roadName);
  const even: { place: Place; isBuilt: boolean }[] = [];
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
  const location = { latitude: from[0], longitude: from[1], middleLatitude: (from[0] + to[0]) / 2 };
  const map = await TerrainTiles.around(location, even.map(({ place }) => toMetres(location, ...place)), () => {}, loadTile);
  const rough = even.map(({ place }) => map.heightAt(...place));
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
  const smoothed = smooth(rough);
  const missingM = topM === undefined ? 0 : topM - smoothed.at(-1)!;
  const heights = limit(smoothed.map((height, i) => height + missingM * Math.max(0, 1 - ((even.length - 1 - i) * STEP_M) / TOP_M)));
  const { route } = routeFromTrack(even.map(({ place }, i) => ({ latitude: place[0], longitude: place[1], heightM: heights[i]! })), name, `famous-${id}`, 1);
  route.location = { ...route.location!, latitude: Number(route.location!.latitude.toFixed(7)), longitude: Number(route.location!.longitude.toFixed(7)) };
  writeFileSync(new URL(`../routes/${id}.json`, import.meta.url), `${JSON.stringify(route)}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  console.log(`${name}: map ${(even.length * STEP_M / 1000).toFixed(1)} km, route ${(road.lengthM / 1000).toFixed(1)} km, ${heights[0]!.toFixed(0)} m to ${heights.at(-1)!.toFixed(0)} m (highest ${Math.max(...heights).toFixed(0)}), climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${Math.min(...gradients).toFixed(1)} to ${Math.max(...gradients).toFixed(1)} %, bridges and tunnels ${builtM} m`);
  if (!process.argv[2]) await new Promise((resolve) => setTimeout(resolve, 5000));
}
