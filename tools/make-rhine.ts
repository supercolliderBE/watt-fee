// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the stages along the Rhine from the official track: node tools/make-rhine.ts <EuroVelo 15.gpx> [stage ...]
// The file comes from https://en.eurovelo.com/ev15 and is not kept here. It has numbered sections, often for both banks.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { RouteCollection } from "../src/core/route/collection.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";
import { makeRoute, metres, summaryOfRoute, type RoadLine } from "./road-maker.ts";

/** Each stage, and the numbers of the sections in the file that it is made of. */
const STAGES: [name: string, sections: number[]][] = [
  ["Andermatt – Disentis/Mustér", [1]],
  ["Disentis/Mustér – Chur", [2, 3, 4]],
  ["Chur – Buchs", [5, 6]],
  ["Buchs – Konstanz", [7, 10, 11]],
  ["Konstanz – Rhine Falls", [12, 13]],
  ["Rhine Falls – Rheinfelden", [14, 15]],
  ["Rheinfelden – Breisach", [16, 27]],
  ["Breisach – Kehl", [28, 29]],
  ["Kehl – Karlsruhe", [30, 31]],
  ["Karlsruhe – Speyer", [32, 33]],
  ["Speyer – Eich", [34, 35]],
  ["Eich – Bingen", [36, 37]],
  ["Bingen – Koblenz", [44, 45]],
  ["Koblenz – Bonn", [46, 47]],
  ["Bonn – Düsseldorf", [52, 53]],
  ["Düsseldorf – Wesel", [54, 55]],
  ["Wesel – Arnhem", [56, 57]],
  ["Arnhem – Amerongen", [62]],
  ["Amerongen – Gorinchem", [63]],
  ["Woudrichem – Rotterdam", [64, 65]],
  ["Rotterdam – Hook of Holland", [66]],
];
const STEEPEST = 0.12;
const DATE = "27 December 2026"; // when the file was downloaded

const [file, ...chosen] = process.argv.slice(2);
if (!file) throw new Error("Which file?");
const sections = new Map([...readFileSync(file, "utf8").matchAll(/<trk>\s*<name>(\d+):.*?<\/trk>/gs)].map(([track, number]): [number, RoadLine] =>
  [Number(number), [...track.matchAll(/<trkpt lat="([-\d.]+)" lon="([-\d.]+)"/g)].map(([, latitude, longitude]) => ({ place: [Number(latitude), Number(longitude)], isBuilt: false }))]));

const folder = new URL("../routes/rhine/", import.meta.url);
for (const [i, [name, numbers]] of STAGES.entries()) {
  if (chosen.length > 0 && !chosen.includes(String(i + 1))) continue;
  const parts = numbers.map((number) => sections.get(number)!);
  const gaps = parts.slice(1).map((part, k) => metres(parts[k]!.at(-1)!.place, part[0]!.place));
  const line = parts.flat().filter(({ place }, k, all) => k === 0 || metres(place, all[k - 1]!.place) > 0.5);
  const { route } = await makeRoute(line, `Stage ${i + 1}: ${name}`, `rhine-stage-${String(i + 1).padStart(2, "0")}`, { steepest: STEEPEST });
  writeFileSync(new URL(`${route.id}.json`, folder), `${JSON.stringify(packRoute(route))}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  const heights = road.samples.map(({ height }) => height);
  const extreme = (values: number[], pick: (a: number, b: number) => number) => values.reduce((a, b) => pick(a, b));
  console.log(`${i + 1} ${name}: ${(road.lengthM / 1000).toFixed(1)} km, ${heights[0]!.toFixed(0)} m to ${heights.at(-1)!.toFixed(0)} m, ${extreme(heights, Math.min).toFixed(0)} to ${extreme(heights, Math.max).toFixed(0)}, climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${extreme(gradients, Math.min).toFixed(1)} to ${extreme(gradients, Math.max).toFixed(1)} %, joins ${gaps.map((gap) => gap.toFixed(0)).join(", ") || "none"} m${road.isLoop ? ", LOOP" : ""}`);
}

const routes = readdirSync(folder).filter((name) => name.startsWith("rhine-stage-")).sort().map((name) => summaryOfRoute(unpackRoute(JSON.parse(readFileSync(new URL(name, folder), "utf8")))!));
const collection: RouteCollection = {
  name: "Along the Rhine",
  about: `${routes.length} stages on the official cycle route, from the Swiss Alps to the North Sea. Contains information from EuroVelo GPX tracks downloaded from www.EuroVelo.com on ${DATE}, which is made available here under the Open Database License (ODbL).`,
  routes,
};
writeFileSync(new URL("collection.json", folder), `${JSON.stringify(collection)}\n`);
