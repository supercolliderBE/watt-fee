// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the stages of the French Grand Tour 2026 from open maps: node tools/make-tour.ts [stage ...]
// Only the places in tour-2026.json are known: villages, passes and corners, with the published distances to some of
// them. The roads between them come from OpenStreetMap: the shortest way over normal roads that passes close to each.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RouteCollection, RouteSummary } from "../src/core/route/collection.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { Road, type Route } from "../src/core/route/route.ts";
import { askRoads, isBuilt, makeRoute, metres, type Place, type RoadLine, type Way } from "./road-maker.ts";

interface Stop {
  name: string;
  at: Place;
  /** The published distance from the start. */
  km?: number;
  /** How far from it the road may pass. 0 for the nearest corner. */
  nearM?: number;
  /** The way to it is a small mountain road, which the map calls a track or a cycle path. */
  byTrack?: boolean;
}
interface Stage { stage: number; name: string; km: number; topM?: number; steepest?: number; stops: Stop[] }

const NEAR_M = 700;
const BESIDE_M = 1500; // a village without a published distance: the race may go around it
const AROUND_M = 4000; // roads this far from the straight lines between the stops are looked at
/** How much longer a road may be than another kind, and still be chosen. Kinds that are not here are never used. */
const KINDS: Record<string, number> = {
  motorway: 3, trunk: 1.6, primary: 1, secondary: 1, tertiary: 1, unclassified: 1.25, residential: 1.4, living_street: 1.6, pedestrian: 2, service: 3, track: 5, cycleway: 5,
  motorway_link: 3, trunk_link: 1.6, primary_link: 1.1, secondary_link: 1.1, tertiary_link: 1.1,
};
const WRONG_WAY = 2; // the race may ride against the traffic
const HEIGHTS = 250; // in the summary

const folder = new URL("../routes/tour-2026/", import.meta.url);
const stages = JSON.parse(readFileSync(new URL("tour-2026.json", import.meta.url), "utf8")) as Stage[];

interface Node { place: Place; next: { to: number; cost: number; isBuilt: boolean }[] }

async function roadsAlong({ stage, stops }: Stage): Promise<Way[]> {
  const line = stops.map(({ at }) => at.join(",")).join(",");
  const kinds = Object.keys(KINDS).filter((kind) => !["service", "track", "cycleway"].includes(kind)).join("|");
  const tracks = stops.flatMap(({ at, byTrack }, i) => (byTrack ? [`way["highway"~"^(service|track|cycleway)$"](around:1500,${stops[i - 1]!.at.join(",")},${at.join(",")});`] : [])).join("");
  const which = `way["highway"~"^(${kinds})$"](around:${AROUND_M},${line});way["highway"~"^(service|track|cycleway)$"]["name"](around:1000,${line});${tracks}`;
  // The map service is free and shared, so its answers are kept while trying things.
  const cache = join(tmpdir(), "watt-fee-roads");
  mkdirSync(cache, { recursive: true });
  const file = join(cache, `${stage}.json`); // delete it after moving a stop far
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Way[];
  const ways = await askRoads(which);
  writeFileSync(file, JSON.stringify(ways));
  return ways;
}

function network(ways: Way[]): Node[] {
  const nodes: Node[] = [];
  const known = new Map<string, number>();
  for (const { tags, geometry } of ways) {
    const slower = KINDS[tags.highway!]!;
    const isRound = tags.junction === "roundabout" || tags.junction === "circular";
    const built = isBuilt(tags);
    const line = geometry.map(({ lat, lon }) => {
      const key = `${lat} ${lon}`;
      const index = known.get(key) ?? nodes.push({ place: [lat, lon], next: [] }) - 1;
      known.set(key, index);
      return index;
    });
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const cost = metres(nodes[a]!.place, nodes[b]!.place) * slower;
      const isOneWay = tags.oneway === "yes" || isRound;
      nodes[a]!.next.push({ to: b, cost: tags.oneway === "-1" ? cost * WRONG_WAY : cost, isBuilt: built });
      if (!isRound) nodes[b]!.next.push({ to: a, cost: isOneWay ? cost * WRONG_WAY : cost, isBuilt: built });
    }
  }
  // Only what hangs together: a stop on a small separate piece could not be reached.
  const piece = nodes.map(() => -1);
  const sizes: number[] = [];
  nodes.forEach((_, start) => {
    if (piece[start] !== -1) return;
    const open = [start];
    piece[start] = sizes.length;
    let size = 0;
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
      size++;
      for (const { to } of [...nodes[node]!.next]) {
        if (piece[to] !== -1) continue;
        piece[to] = sizes.length;
        open.push(to);
      }
    }
    sizes.push(size);
  });
  const largest = sizes.indexOf(sizes.reduce((a, b) => Math.max(a, b)));
  return nodes.map((node, i) => (piece[i] === largest ? node : { place: [0, 0], next: [] }));
}

/** The open places of a search, cheapest first. */
class Queue {
  private items: [cost: number, node: number][] = [];
  add(cost: number, node: number): void {
    const { items } = this;
    let i = items.push([cost, node]) - 1;
    for (let up = (i - 1) >> 1; i > 0 && items[up]![0] > cost; i = up, up = (i - 1) >> 1) [items[i], items[up]] = [items[up]!, items[i]!];
  }
  take(): [cost: number, node: number] | undefined {
    const { items } = this;
    const first = items[0];
    const last = items.pop();
    if (!first || !last || items.length === 0) return first;
    items[0] = last;
    for (let i = 0; ;) {
      let least = i;
      for (const child of [2 * i + 1, 2 * i + 2]) if (child < items.length && items[child]![0] < items[least]![0]) least = child;
      if (least === i) return first;
      [items[i], items[least]] = [items[least]!, items[i]!];
      i = least;
    }
  }
}

/** The cheapest way that passes all stops, in their order. */
function findWay(nodes: Node[], stops: Stop[]): { line: RoadLine; passed: number[] } {
  const close = stops.map(({ name, at, km, nearM = km === undefined ? BESIDE_M : NEAR_M }) => {
    const away = nodes.map(({ place }) => metres(place, at));
    const nearest = away.reduce((a, b) => Math.min(a, b));
    const found = away.flatMap((m, i) => (m <= Math.max(nearest, nearM) ? [i] : []));
    if (nearest > Math.max(150, nearM)) console.log(`  ${name}: the nearest road is ${nearest.toFixed(0)} m away`);
    return found;
  });
  // From all places near one stop at once to those near the next, and so on.
  let costs = new Map(close[0]!.map((node) => [node, 0]));
  const legs: Map<number, { before: number; isBuilt: boolean }>[] = [];
  for (const wanted of close.slice(1)) {
    const best = new Map(costs);
    const from = new Map<number, { before: number; isBuilt: boolean }>();
    const queue = new Queue();
    for (const [node, cost] of costs) queue.add(cost, node);
    const missing = new Set(wanted);
    let latest = Infinity;
    for (let next = queue.take(); next && missing.size > 0 && next[0] < latest; next = queue.take()) {
      const [cost, node] = next;
      if (cost > best.get(node)!) continue;
      if (missing.delete(node) && latest === Infinity) latest = cost + 6 * BESIDE_M;
      for (const { to, cost: more, isBuilt } of nodes[node]!.next) {
        if (cost + more >= (best.get(to) ?? Infinity)) continue;
        best.set(to, cost + more);
        from.set(to, { before: node, isBuilt });
        queue.add(cost + more, to);
      }
    }
    legs.push(from);
    costs = new Map(wanted.flatMap((node) => (best.has(node) && !missing.has(node) ? [[node, best.get(node)!]] : [])));
    if (costs.size === 0) throw new Error(`No way was found to ${stops[legs.length]!.name}`);
  }
  let node = [...costs].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  const line: RoadLine = [{ place: nodes[node]!.place, isBuilt: false }];
  const passed = [0];
  for (const from of legs.toReversed()) {
    for (let step = from.get(node); step; step = from.get(node)) {
      node = step.before;
      line.push({ place: nodes[node]!.place, isBuilt: step.isBuilt });
    }
    passed.push(line.length - 1);
  }
  return withoutSpurs(line.reverse(), passed.reverse().map((i) => line.length - 1 - i));
}

/** Leaves out going to a stop beside the road and straight back: the race just rode past. */
function withoutSpurs(line: RoadLine, passed: number[]): { line: RoadLine; passed: number[] } {
  const kept: RoadLine = [];
  let spurM = 0;
  const at = line.map((step) => {
    if (kept.at(-2)?.place === step.place) {
      spurM += metres(step.place, kept.at(-1)!.place);
      kept.pop();
      kept[kept.length - 1] = step; // which knows where the way goes from here
    } else if (kept.at(-1)?.place !== step.place) {
      if (spurM > 600) console.log(`  a spur of ${spurM.toFixed(0)} m was left out near ${step.place}`);
      spurM = 0;
      kept.push(step);
    }
    return kept.length - 1;
  });
  return { line: kept, passed: passed.map((i) => Math.min(at[i]!, kept.length - 1)) };
}

/** Where the way comes closest to each stop, compared with the published distances. */
function compare({ stops, km }: Stage, line: RoadLine, passed: number[]): void {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + metres(line[i - 1]!.place, line[i]!.place));
  let before = { real: 0, made: 0 };
  let names: string[] = [];
  stops.forEach((stop, s) => {
    const [from, to] = [passed[Math.max(0, s - 1)]!, passed[Math.min(passed.length - 1, s + 1)]!];
    let nearest = from;
    for (let i = from; i <= to; i++) if (metres(line[i]!.place, stop.at) < metres(line[nearest]!.place, stop.at)) nearest = i;
    const made = at[nearest]! / 1000;
    names.push(`${stop.name} ${made.toFixed(1)}`);
    if (stop.km === undefined) return;
    const [real, mine] = [stop.km - before.real, made - before.made];
    console.log(`  ${Math.abs(real - mine) > 1 ? "!!" : "  "} ${mine.toFixed(1)} km, published ${real.toFixed(1)}: ${names.join(", ")}`);
    before = { real: stop.km, made };
    names = [];
  });
  console.log(`  ${(at.at(-1)! / 1000).toFixed(1)} km in all, published ${km}`);
}

const isTrial = process.argv.includes("--trial"); // only looks for the roads
const chosen = process.argv.slice(2).filter((word) => word !== "--trial").map(Number);
for (const stage of stages) {
  if (chosen.length > 0 && !chosen.includes(stage.stage)) continue;
  const id = `stage-${String(stage.stage).padStart(2, "0")}`;
  console.log(`${id} ${stage.name}`);
  const { line, passed } = findWay(network(await roadsAlong(stage)), stage.stops);
  compare(stage, line, passed);
  if (isTrial) continue;
  const { route, heights, builtM } = await makeRoute(line, `Stage ${stage.stage}: ${stage.name}`, `tour-2026-${id}`, { topM: stage.topM, steepest: stage.steepest });
  writeFileSync(new URL(`${route.id}.json`, folder), `${JSON.stringify(route)}\n`);
  const road = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  const gradients = road.samples.map(({ gradientPercent }) => gradientPercent);
  console.log(`  route ${(road.lengthM / 1000).toFixed(1)} km, ${heights[0]!.toFixed(0)} m to ${heights.at(-1)!.toFixed(0)} m, highest ${Math.max(...heights).toFixed(0)}, climbing ${new Elevation(road).climbPerLapM.toFixed(0)} m, gradient ${Math.min(...gradients).toFixed(1)} to ${Math.max(...gradients).toFixed(1)} %, bridges and tunnels ${(builtM / 1000).toFixed(1)} km`);
}

if (!isTrial) {
  const routes = readdirSync(folder).filter((file) => file.startsWith("tour-2026-")).sort().map((file): RouteSummary => {
    const { id, name, segments } = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as Route;
    const road = new Road(segments[0]!.points, segments[0]!.isLoop);
    const heights = Array.from({ length: HEIGHTS + 1 }, (_, i) => Math.round(road.at((i / HEIGHTS) * road.lengthM).height));
    return { id, name, lengthM: Math.round(road.lengthM), climbM: Math.round(new Elevation(road).climbPerLapM), heights };
  });
  const collection: RouteCollection = { name: "French Grand Tour 2026", about: "All 21 stages, over the real roads.", routes };
  writeFileSync(new URL("collection.json", folder), `${JSON.stringify(collection)}\n`);
}
