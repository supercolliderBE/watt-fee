// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the famous routes that come with the game, from open maps: node tools/make-routes.ts [id ...]
// The road comes from OpenStreetMap and the heights from Terrain Tiles. Only needed to add or change a route.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Elevation } from "../src/core/route/elevation.ts";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";
import { FAMOUS_ROADS } from "./famous-roads.ts";
import { askRoads, isBuilt as isBuiltRoad, makeRoute, metres, STEP_M, summaryOfRoute, surfacesOf, type Place, type RoadLine, type Way } from "./road-maker.ts";

const ROADS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian";
const AROUND = 0.05; // degrees of latitude around both ends

async function roadsAround(from: Place, to: Place, tracks: boolean): Promise<Way[]> {
  const beside = AROUND / Math.cos((from[0] * Math.PI) / 180); // as many metres to the east and west
  const box = [Math.min(from[0], to[0]) - AROUND, Math.min(from[1], to[1]) - beside, Math.max(from[0], to[0]) + AROUND, Math.max(from[1], to[1]) + beside];
  return askRoads(`way["highway"~"^(${ROADS}${tracks ? "|track" : ""})$"](${box.join(",")});`);
}

interface Step { key: string; cost: number }

function put(heap: Step[], step: Step): void {
  let i = heap.push(step) - 1;
  for (let up = (i - 1) >> 1; i > 0 && heap[up]!.cost > step.cost; up = (i - 1) >> 1) {
    heap[i] = heap[up]!;
    heap[(i = up)] = step;
  }
}

function takeFirst(heap: Step[]): Step {
  const first = heap[0]!;
  const last = heap.pop()!;
  if (heap.length === 0) return first;
  heap[0] = last;
  for (let i = 0; ; ) {
    const [left, right] = [2 * i + 1, 2 * i + 2];
    const next = right < heap.length && heap[right]!.cost < heap[left]!.cost ? right : left;
    if (next >= heap.length || heap[next]!.cost >= last.cost) return first;
    heap[i] = heap[next]!;
    heap[(i = next)] = last;
  }
}

/** The shortest way over the roads. One-way streets do not count on roads that are closed for a race. */
function findWay(ways: Way[], from: Place, to: Place, road: RegExp | undefined, isClosed: boolean): RoadLine {
  const places = new Map<string, { place: Place; next: { key: string; cost: number; isBuilt: boolean; isRoad: boolean; isSmall: boolean }[] }>();
  for (const { tags, geometry } of ways) {
    const isRoad = [...(tags.ref ?? "").split(/\s*;\s*/), tags.name ?? ""].some((name) => !road || road.test(name));
    const isSmall = /^(residential|living_street|service|pedestrian)$/.test(tags.highway ?? "");
    const slower = road ? (isRoad ? 1 : 4) : isSmall ? 2 : 1;
    const isBuilt = isBuiltRoad(tags);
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
      if (isClosed || tags.oneway !== "-1") a.node.next.push({ key: b.key, cost, isBuilt, isRoad, isSmall });
      if (isClosed || (!isRound && tags.oneway !== "yes")) b.node.next.push({ key: a.key, cost, isBuilt, isRoad, isSmall });
    }
  }
  // Both ends lie on the road itself, not on a path or a drive close to it. The end is a place that can be reached.
  const onRoad = [...places].filter(([, { next }]) => next.some(({ isRoad, isSmall }) => (road ? isRoad : !isSmall)));
  const nearest = (keys: string[], wanted: Place) => keys.reduce((a, b) => (metres(places.get(b)!.place, wanted) < metres(places.get(a)!.place, wanted) ? b : a));
  const start = nearest(onRoad.map(([key]) => key), from);
  const best = new Map([[start, { cost: 0, before: "", isBuilt: false }]]);
  const open = [{ key: start, cost: 0 }]; // a heap: the one with the lowest cost is first
  while (open.length > 0) {
    const { key, cost } = takeFirst(open);
    if (cost > best.get(key)!.cost) continue;
    for (const next of places.get(key)!.next) {
      const total = cost + next.cost;
      if (total >= (best.get(next.key)?.cost ?? Infinity)) continue;
      best.set(next.key, { cost: total, before: key, isBuilt: next.isBuilt });
      put(open, { key: next.key, cost: total });
    }
  }
  const end = nearest([...best.keys()].filter((key) => places.get(key)!.next.some(({ isRoad }) => isRoad)), to);
  const way: RoadLine = [];
  let isBuilt = false;
  for (let key = end; key; key = best.get(key)!.before) {
    way.push({ place: places.get(key)!.place, isBuilt });
    isBuilt = best.get(key)!.isBuilt;
  }
  return way.reverse();
}

const wanted = process.argv.slice(2);
for (const { id, name, from, to, topM, tracks = false, road: roadName, steepest, smoothM, streetM, crater, km, highestM } of Object.values(FAMOUS_ROADS).flat()) {
  if (wanted.length > 0 && !wanted.includes(id)) continue;
  console.log(`\n${id}: should be ${km ?? "?"} km and ${highestM ?? "?"} m high`);
  const ways = await roadsAround(from, to, tracks);
  const way = findWay(ways, from, to, roadName, tracks);
  const { route, even, heights, builtM, mapTopM } = await makeRoute(way, name, `famous-${id}`, { topM, steepest, smoothM });
  // Nobody lays tarmac in Antarctica, but the map does not say so everywhere.
  route.segments[0]!.surfaces = from[0] < -60 ? [[0, "gravel"]] : surfacesOf(route, ways);
  if (streetM) route.segments[0]!.streetM = streetM;
  if (crater) route.setting.crater = crater;
  writeFileSync(new URL(`../routes/${id}.json`, import.meta.url), `${JSON.stringify(packRoute(route))}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  const highest = heights.indexOf(Math.max(...heights));
  console.log(`Ends ${metres(from, way[0]!.place).toFixed(0)} m and ${metres(to, way.at(-1)!.place).toFixed(0)} m from the wanted places, highest after ${(highest * STEP_M / 1000).toFixed(1)} km at ${even[highest]!.place.map((x) => x.toFixed(5))}, ${mapTopM.toFixed(0)} m at the end on the map`);
  console.log(`${name}: map ${(even.length * STEP_M / 1000).toFixed(1)} km, route ${(road.lengthM / 1000).toFixed(1)} km, ${heights[0]!.toFixed(0)} m to ${heights.at(-1)!.toFixed(0)} m (highest ${Math.max(...heights).toFixed(0)}), climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${Math.min(...gradients).toFixed(1)} to ${Math.max(...gradients).toFixed(1)} %, bridges and tunnels ${builtM} m`);
  await new Promise((resolve) => setTimeout(resolve, 5000));
}

// The menu of the game only gets this list. A route itself is loaded to ride it.
const folder = new URL("../routes/famous/", import.meta.url);
mkdirSync(folder, { recursive: true });
const summaries = Object.entries(FAMOUS_ROADS).flatMap(([country, roads]) => roads.flatMap(({ id }) => {
  const file = new URL(`../${id}.json`, folder);
  return existsSync(file) ? [{ ...summaryOfRoute(unpackRoute(JSON.parse(readFileSync(file, "utf8")))!), country }] : [];
}));
writeFileSync(new URL("summary.json", folder), `${JSON.stringify(summaries)}\n`);
