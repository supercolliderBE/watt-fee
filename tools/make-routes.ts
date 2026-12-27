// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the famous routes that come with the game, from open maps: node tools/make-routes.ts [id]
// The road comes from OpenStreetMap and the heights from Terrain Tiles. Only needed to add or change a route.
import { writeFileSync } from "node:fs";
import { Elevation } from "../src/core/route/elevation.ts";
import { Road } from "../src/core/route/route.ts";
import { askRoads, isBuilt as isBuiltRoad, makeRoute, metres, STEP_M, type Place, type RoadLine, type Way } from "./road-maker.ts";

/** `steepest` and `smoothM` replace the usual limits for short or very steep roads. `topM` is the known height of the end: the map makes sharp summits too low. `road` is the number or name of the road on the map. Other roads are only used where that one does not go. */
const ROUTES: { id: string; name: string; from: Place; to: Place; road: RegExp; topM?: number; steepest?: number; smoothM?: number }[] = [
  { id: "stelvio", name: "Stelvio Pass", from: [46.618, 10.59], to: [46.5286, 10.453], road: /^SS38$/, topM: 2757 },
  { id: "alpe-dhuez", name: "Alpe d'Huez", from: [45.0585, 6.0345], to: [45.092, 6.069], road: /^D ?211$/ },
  { id: "ventoux", name: "Mont Ventoux", from: [44.124, 5.18], to: [44.1736, 5.2786], road: /^D ?974( G)?$/, topM: 1909 },
  { id: "tourmalet", name: "Col du Tourmalet", from: [42.872, -0.003], to: [42.9083, 0.1451], road: /^D ?918$/, topM: 2115 },
  { id: "grossglockner", name: "Grossglockner High Alpine Road", from: [47.284, 12.823], to: [47.1168, 12.8239], road: /^(Großglockner Hochalpenstraße|Glocknerstraße)$/, topM: 2428 },
  { id: "sa-calobra", name: "Sa Calobra", from: [39.851, 2.7991], to: [39.82754, 2.81799], road: /^Ma-2141$/, topM: 682 },
  { id: "tremola", name: "Gotthard Pass by the Tremola", from: [46.529, 8.608], to: [46.55901, 8.56232], road: /^(561|Via San Gottardo)$/, topM: 2106 },
  { id: "bealach-na-ba", name: "Bealach na Bà", from: [57.4183, -5.6026], to: [57.41158, -5.70075], road: /^C1087$/, topM: 626, steepest: 0.2 },
  { id: "trollstigen", name: "Trollstigen", from: [62.5, 7.67], to: [62.432, 7.664], road: /^63$/ },
  { id: "vrsic", name: "Vršič Pass", from: [46.484, 13.785], to: [46.43478, 13.74371], road: /^206$/, topM: 1611 },
  { id: "muur", name: "Muur van Geraardsbergen", from: [50.7716, 3.8797], to: [50.77223, 3.89012], road: /^(Brugstraat|Markt|Vesten|Oudebergstraat|Oudeberg|Kapelmuur)$/, steepest: 0.2, smoothM: 40 },
  { id: "schauinsland", name: "Schauinsland", from: [47.9682, 7.853], to: [47.90826, 7.89205], road: /^L 124$/ },
  { id: "haleakala", name: "Haleakalā", from: [20.915, -156.382], to: [20.7097, -156.2533], road: /^HI (36|37|365|377|378|390)$/, topM: 3055 },
  { id: "letras", name: "Alto de Letras", from: [5.2, -74.893], to: [5.04434, -75.33253], road: /^50$/, topM: 3679 },
  { id: "fuji", name: "Mount Fuji Subaru Line", from: [35.4523, 138.7587], to: [35.395, 138.733], road: /^(707|富士スバルライン)$/, topM: 2305 },
  { id: "hotham", name: "Mount Hotham", from: [-36.889, 147.0644], to: [-36.97419, 147.13229], road: /^B500$/ },
  { id: "chapmans-peak", name: "Chapman's Peak Drive", from: [-34.0466, 18.3618], to: [-34.0971, 18.3703], road: /^M6$/, steepest: 0.09 },
];
const ROADS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian";
const AROUND = 0.05; // degrees around both ends

async function roadsAround(from: Place, to: Place): Promise<Way[]> {
  const box = [Math.min(from[0], to[0]) - AROUND, Math.min(from[1], to[1]) - AROUND, Math.max(from[0], to[0]) + AROUND, Math.max(from[1], to[1]) + AROUND];
  return askRoads(`way["highway"~"^(${ROADS})$"](${box.join(",")});`);
}

/** The shortest way over the roads. */
function findWay(ways: Way[], from: Place, to: Place, road: RegExp): RoadLine {
  const places = new Map<string, { place: Place; next: { key: string; cost: number; isBuilt: boolean; isRoad: boolean }[] }>();
  for (const { tags, geometry } of ways) {
    const isRoad = [...(tags.ref ?? "").split(/\s*;\s*/), tags.name ?? ""].some((name) => road.test(name));
    const slower = isRoad ? 1 : 4;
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
  const way: RoadLine = [];
  if (!best.has(end)) throw new Error("No way was found over these roads");
  let isBuilt = false;
  for (let key = end; key; key = best.get(key)!.before) {
    way.push({ place: places.get(key)!.place, isBuilt });
    isBuilt = best.get(key)!.isBuilt;
  }
  return way.reverse();
}

for (const { id, name, from, to, topM, road: roadName, steepest, smoothM } of ROUTES) {
  if (process.argv[2] && process.argv[2] !== id) continue;
  const way = findWay(await roadsAround(from, to), from, to, roadName);
  const { route, even, heights, builtM, mapTopM } = await makeRoute(way, name, `famous-${id}`, { topM, steepest, smoothM });
  writeFileSync(new URL(`../routes/${id}.json`, import.meta.url), `${JSON.stringify(route)}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  const highest = heights.indexOf(Math.max(...heights));
  console.log(`Ends ${metres(from, way[0]!.place).toFixed(0)} m and ${metres(to, way.at(-1)!.place).toFixed(0)} m from the wanted places, highest after ${(highest * STEP_M / 1000).toFixed(1)} km at ${even[highest]!.place.map((x) => x.toFixed(5))}, ${mapTopM.toFixed(0)} m at the end on the map`);
  console.log(`${name}: map ${(even.length * STEP_M / 1000).toFixed(1)} km, route ${(road.lengthM / 1000).toFixed(1)} km, ${heights[0]!.toFixed(0)} m to ${heights.at(-1)!.toFixed(0)} m (highest ${Math.max(...heights).toFixed(0)}), climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${Math.min(...gradients).toFixed(1)} to ${Math.max(...gradients).toFixed(1)} %, bridges and tunnels ${builtM} m`);
  if (!process.argv[2]) await new Promise((resolve) => setTimeout(resolve, 5000));
}
