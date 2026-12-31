// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the stages along the Atlantic from the official track: node tools/make-atlantic.ts <EuroVelo 1.gpx> [stage ...]
// The file comes from https://en.eurovelo.com/ev1 ("Download full route") and is not kept here.
// Where the road is gravel is not in the routes: the game finds that out from the same open map.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { STREETS, streetMapAround } from "../src/adapters/terrain/street-map.ts";
import type { RouteCollection } from "../src/core/route/collection.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { toMetres } from "../src/core/route/location.ts";
import { Road } from "../src/core/route/route.ts";
import type { Way } from "../src/core/route/way.ts";
import { makeRoute, metres, type Place, type RoadLine, STEP_M, summaryOfRoute } from "./road-maker.ts";

/** The most beautiful parts of a route of 11,200 km, and the numbers of the sections in the file that they are made of. */
const STAGES: [name: string, sections: number[]][] = [
  ["Nordkapp – Honningsvåg", [1]],
  ["Botnhamn – Skaland", [13]],
  ["Svolvær – Leknes", [19]],
  ["Leknes – Moskenes", [20]],
  ["Saltstraumen – Storvik", [22]],
  ["Kårvåg – Elnesvågen", [43]],
  ["Alversund – Bergen", [57]],
  ["Inverness – Kingussie", [62]],
  ["Killin – Callander", [65]],
  ["Creeslough – Dungloe", [78]],
  ["Newport – Leenaun", [87]],
  ["Leenaun – Clifden", [88]],
  ["Kinvarra – Doolin", [92]],
  ["Glenbeigh – Waterville", [101]],
  ["Kenmare – Castletownbere", [103]],
  ["Fishguard – Haverfordwest", [116]],
  ["Bampton – Barnstaple", [125]],
  ["Roscoff – Morlaix", [128]],
  ["Pontivy – Josselin", [133]],
  ["La Rochelle – Rochefort", [149]],
  ["Lège-Cap-Ferret – Arcachon", [156]],
  ["Biarritz – Hendaye", [164, 165]],
  ["Santesteban – Sarasate", [167]],
  ["Pamplona – Estella-Lizarra", [169]],
  ["Cáceres – Mérida", [187]],
  ["Lagos – Sagres", [200]],
  ["Sagres – Carrapateira", [201]],
  ["Lisbon – Azenhas do Mar", [210]],
  ["Porto – Vila do Conde", [222]],
  ["Muros – Fisterra", [235]],
];
const STEEPEST = 0.13;
const LOWEST_M = 2; // nowhere on this route is the road under the sea without a tunnel
const DATE = "31 December 2026"; // when the file was downloaded
const BESIDE_M = 25; // the track has a point about every 100 m, so it cuts corners
const ALONG = 0.87; // less than 30 degrees apart

const [file, ...chosen] = process.argv.slice(2);
if (!file) throw new Error("Which file?");
const sections = new Map([...readFileSync(file, "utf8").matchAll(/<trk>\s*<name>(\d+):.*?<\/trk>/gs)].map(([track, number]): [number, Place[]] =>
  [Number(number), [...track.matchAll(/<trkpt lat="([-\d.]+)" lon="([-\d.]+)"/g)].map(([, latitude, longitude]) => [Number(latitude), Number(longitude)])]));

const { tiles } = (await (await fetch(STREETS)).json()) as { tiles: [string] };
const loadStreets = async (zoom: number, x: number, y: number) => {
  const answer = await fetch(tiles[0].replace("{z}", `${zoom}`).replace("{x}", `${x}`).replace("{y}", `${y}`));
  if (answer.status === 404 || answer.status === 204) return undefined; // the sea
  if (!answer.ok) throw new Error(`The map of streets answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};

/** The line with a point every few metres, which tells where it is on a bridge or in a tunnel: where the nearest way in the same direction is one. */
async function markBuilt(track: Place[]): Promise<RoadLine> {
  const line = track.slice(1).flatMap((end, i) => {
    const start = track[i]!;
    const steps = Math.max(1, Math.ceil(metres(start, end) / STEP_M));
    return Array.from({ length: steps }, (_, k): Place => [start[0] + ((end[0] - start[0]) * k) / steps, start[1] + ((end[1] - start[1]) * k) / steps]);
  }).concat([track.at(-1)!]);
  const location = { latitude: line[0]![0], longitude: line[0]![1], middleLatitude: (line[0]![0] + line.at(-1)![0]) / 2 };
  const points = line.map((place) => toMetres(location, ...place));
  const { ways } = await streetMapAround(location, points, undefined, loadStreets);

  // All pieces of road in squares, to find those near a point quickly.
  const squareOf = (east: number, north: number) => `${Math.floor(east / BESIDE_M)} ${Math.floor(north / BESIDE_M)}`;
  type Piece = { a: Way["line"][number]; dx: number; dy: number; lengthM: number; isBuilt: boolean };
  const squares = new Map<string, Set<Piece>>();
  for (const { kind, on, line: way } of ways) {
    if (kind === "water") continue;
    way.slice(1).forEach((b, i) => {
      const a = way[i]!;
      const [dx, dy] = [b.east - a.east, b.north - a.north];
      const lengthM = Math.hypot(dx, dy);
      if (lengthM < 0.1) return;
      const piece = { a, dx, dy, lengthM, isBuilt: on !== "land" };
      for (let m = 0; m <= lengthM + STEP_M; m += STEP_M) {
        const part = Math.min(1, m / lengthM);
        const square = squareOf(a.east + dx * part, a.north + dy * part);
        squares.set(square, (squares.get(square) ?? new Set()).add(piece));
      }
    });
  }
  return line.map((place, i) => {
    const { east, north } = points[i]!;
    const [before, after] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!];
    const [x, y] = [after.east - before.east, after.north - before.north];
    let nearest = { awayM: BESIDE_M, isBuilt: false };
    for (const across of [-1, 0, 1]) for (const up of [-1, 0, 1]) {
      for (const { a, dx, dy, lengthM, isBuilt } of squares.get(squareOf(east + across * BESIDE_M, north + up * BESIDE_M)) ?? []) {
        if (Math.abs(dx * x + dy * y) < ALONG * lengthM * Math.hypot(x, y)) continue;
        const along = Math.max(0, Math.min(1, ((east - a.east) * dx + (north - a.north) * dy) / lengthM ** 2));
        const awayM = Math.hypot(east - a.east - along * dx, north - a.north - along * dy);
        if (awayM < nearest.awayM) nearest = { awayM, isBuilt };
      }
    }
    return { place, isBuilt: nearest.isBuilt };
  });
}

const folder = new URL("../routes/atlantic/", import.meta.url);
for (const [i, [name, numbers]] of STAGES.entries()) {
  if (chosen.length > 0 && !chosen.includes(String(i + 1))) continue;
  const id = `atlantic-stage-${String(i + 1).padStart(2, "0")}`;
  const line = numbers.flatMap((number) => sections.get(number)!).filter((place, k, all) => k === 0 || metres(place, all[k - 1]!) > 0.5);
  const { route, builtM } = await makeRoute(await markBuilt(line), `Stage ${i + 1}: ${name}`, id, { steepest: STEEPEST, lowestM: LOWEST_M });
  writeFileSync(new URL(`${id}.json`, folder), `${JSON.stringify(packRoute(route))}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  const heights = road.samples.map(({ height }) => height);
  const extreme = (values: number[], pick: (a: number, b: number) => number) => values.reduce((a, b) => pick(a, b));
  console.log(`${i + 1} ${name} (${route.location?.country}): ${(road.lengthM / 1000).toFixed(1)} km, ${extreme(heights, Math.min).toFixed(0)} to ${extreme(heights, Math.max).toFixed(0)} m, climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${extreme(gradients, Math.min).toFixed(1)} to ${extreme(gradients, Math.max).toFixed(1)} %, bridges and tunnels ${(builtM / 1000).toFixed(1)} km${road.isLoop ? ", LOOP" : ""}`);
}

const routes = readdirSync(folder).filter((name) => name.startsWith("atlantic-stage-")).sort().map((name) => summaryOfRoute(unpackRoute(JSON.parse(readFileSync(new URL(name, folder), "utf8")))!));
const collection: RouteCollection = {
  name: "Along the Atlantic",
  about: `${routes.length} of the most beautiful stages of the official cycle route from the North Cape to Fisterra, the end of the earth. You skip the parts between them. Contains information from EuroVelo GPX tracks downloaded from www.EuroVelo.com on ${DATE}, which is made available here under the Open Database License (ODbL).`,
  routes,
};
writeFileSync(new URL("collection.json", folder), `${JSON.stringify(collection)}\n`);
