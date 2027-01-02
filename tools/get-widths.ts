// SPDX-License-Identifier: AGPL-3.0-or-later
// Looks up how wide the roads of the routes really are, in OpenStreetMap: node tools/get-widths.ts [part of a name]
// Run it again after a route was made again. Answers are kept in the temporary folder, so it can be stopped and started.
// With --trial, it changes no routes.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toMetres } from "../src/core/route/location.ts";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";
import { valuesAlong } from "../src/core/route/surface.ts";
import { PATH_COUNTS_M } from "../src/core/route/width.ts";
import { askRoads, type Way } from "./road-maker.ts";

const PART = 250; // places in one question
const EVERY = 8; // samples: 40 m
const WAIT_MS = 1000; // between questions: the service is free and shared
const PATHS = /^(path|footway|cycleway|pedestrian|steps|bridleway)$/;
const LANE_M = 3.1;
const SHORTEST_M = 80; // a shorter piece is a junction
const TRIES = 120; // an hour

/** In metres, or 0 if the map does not say. Two lanes say nothing new: that is what a road of most kinds has. */
function widthOf({ width = "", est_width = "", lanes = "", highway = "" }: Way["tags"]): number {
  const measured = Number(/^(\d+([.,]\d+)?)( ?m)?$/.exec(width || est_width)?.[1]?.replace(",", "."));
  if (measured >= 1 && measured <= 20) return Math.round(Math.min(14, Math.max(2.8, measured)) * 10) / 10;
  const count = PATHS.test(highway) ? 0 : Number(lanes);
  return count === 1 ? 3.5 : count >= 3 && count <= 6 ? Math.min(14, count * LANE_M) : 0;
}

const root = join(import.meta.dirname, "..", "routes");
const answers = join(tmpdir(), "watt-fee-widths");
mkdirSync(answers, { recursive: true });
const [isTrial, wanted] = [process.argv.includes("--trial"), process.argv.slice(2).find((word) => !word.startsWith("--")) ?? ""];
const ready: [file: string, content: string][] = [];
let [allM, knownM] = [0, 0];
for (const name of readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".json") && file.includes(wanted)).sort((a, b) => Number(a.includes("/")) - Number(b.includes("/")) || a.localeCompare(b))) {
  const route = unpackRoute(JSON.parse(readFileSync(join(root, name), "utf8")));
  if (!route?.location || route.segments[0]!.streetM) continue;
  const { location, segments: [segment] } = route;
  const road = new Road(segment!.points, segment!.isLoop);
  const drawn = road.drawn.filter(({ distanceM }) => distanceM >= 0 && distanceM <= road.lengthM);
  const [origin, one] = [toMetres(location, 0, 0), toMetres(location, 1, 1)]; // to go the other way round
  const places = drawn.filter((_, i) => i % EVERY === 0 || i === drawn.length - 1).map(({ east, north }) =>
    `${((north - origin.north) / (one.north - origin.north)).toFixed(5)},${((east - origin.east) / (one.east - origin.east)).toFixed(5)}`);
  const found = new Map<string, Way>();
  for (let from = 0; from < places.length - 1; from += PART) {
    const kept = join(answers, `${route.id}-${from}.json`);
    if (!existsSync(kept)) {
      const startMs = Date.now();
      const all = await askRoads(`way[highway](around:12,${places.slice(from, from + PART + 1).join(",")});`, TRIES);
      if (all.length === 0) throw new Error("A road without roads");
      writeFileSync(kept, JSON.stringify(all.map(({ tags: { highway, width, est_width, lanes }, geometry }) => ({ tags: { highway, width, est_width, lanes }, geometry }))));
      console.log(`  ${route.id} ${from}: ${all.length} ways in ${Date.now() - startMs} ms`);
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
    for (const way of JSON.parse(readFileSync(kept, "utf8")) as Way[]) found.set(JSON.stringify(way.geometry), way);
  }
  const ways = [...found.values()].map(({ tags, geometry }) => ({
    value: widthOf(tags), line: geometry.map(({ lat, lon }) => toMetres(location, lat, lon)), lessLikelyM: PATHS.test(tags.highway!) ? PATH_COUNTS_M : 0,
  }));
  const endOf = (all: [number, number][], i: number) => all[i + 1]?.[0] ?? road.lengthM;
  const widths = valuesAlong(drawn, ways, 0).map(([fromM, widthM], i, all): [number, number] => [fromM, endOf(all, i) - fromM < SHORTEST_M ? 0 : widthM])
    .filter(([, widthM], i, all) => widthM !== all[i - 1]?.[1]);
  const here = widths.reduce((sum, [fromM, widthM], i) => sum + (widthM ? endOf(widths, i) - fromM : 0), 0);
  [allM, knownM] = [allM + road.lengthM, knownM + here];
  console.log(`${route.id}: ${ways.length} ways, known for ${Math.round((100 * here) / road.lengthM)}%`, isTrial ? JSON.stringify(widths).slice(0, 300) : "");
  delete segment!.widths;
  if (here > 0) segment!.widths = widths[0]![0] === 0 ? widths : [[0, 0], ...widths];
  ready.push([name, `${JSON.stringify(packRoute(route))}\n`]);
}
console.log(`In all ${Math.round(allM / 1000)} km, known for ${Math.round(knownM / 1000)} km`);
if (!isTrial) for (const [name, content] of ready) writeFileSync(join(root, name), content);
