// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf, type Building } from "../../core/route/building.ts";
import { toMetres, type RouteLocation } from "../../core/route/location.ts";
import type { Green } from "../../core/route/green.ts";
import type { NamedPlace } from "../../core/route/named-place.ts";
import type { Way } from "../../core/route/way.ts";
import { inParallel, loadSaved, tilesAround, type Level } from "./map-pictures.ts";
import { SERVICES } from "./services.ts";
import { readShapes, type Shape } from "./vector-tile.ts";

// Buildings, roads and rivers of OpenStreetMap, from OpenFreeMap: free and without a key, but without a promise that it always works.
// See https://openfreemap.org. The credits it asks for are in src/ui/credits.ts.
export const STREETS = `${SERVICES.streets}/planet`;
const LEVEL: Level = { zoom: 14, aroundM: 600 };
const SMALLEST_M2 = 9;
const USUAL_HEIGHT_M = 8;
/** How wide each class usually is. The map has no measured widths. Classes that are not here, such as railways, are left out. */
const ROADS: Record<string, [kind: Way["kind"], widthM: number]> = {
  motorway: ["street", 10], trunk: ["street", 8], primary: ["street", 7.5], secondary: ["street", 6.8], tertiary: ["street", 6],
  minor: ["street", 5], service: ["street", 3.5], track: ["track", 2.8], path: ["path", 1.3],
};
/** Classes in the layer with what covers the land. Its parks are finer than what a satellite sees. */
const GREENS: Record<string, Green["kind"]> = { grass: "grass", wood: "trees" };
/** Of the grass, this is mown. */
const MOWN = new Set(["park", "garden", "grass", "flowerbed", "village_green", "golf_course", "recreation_ground"]);
/** Classes in the layer with what land is used for. What is later lies on top. */
const GROUNDS: [string, Green["kind"]][] = [["school", "lawn"], ["kindergarten", "lawn"], ["college", "lawn"], ["university", "lawn"], ["hospital", "lawn"], ["cemetery", "lawn"], ["stadium", "lawn"], ["playground", "lawn"], ["pitch", "pitch"]];
const WATERS: Record<string, number> = { river: 9, canal: 7, stream: 1.8 };
/** Classes in the layers with names, and what they are here. */
const NAMED: Record<string, NamedPlace["kind"]> = { city: "city", town: "town", village: "village", hamlet: "hamlet", quarter: "quarter", saddle: "pass", peak: "peak", volcano: "peak" };
const LONGEST_NAME = 60;
const CHURCH_WITHIN_M = 25; // of the place that is marked as a church

type LoadTile = (zoom: number, x: number, y: number) => Promise<Uint8Array | undefined>;

/** All buildings, roads, rivers, parks and names near a road. Fails if any part of the map cannot be loaded. */
export async function streetMapAround(
  location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void = () => {}, load: LoadTile = tileLoader(),
): Promise<{ buildings: Building[]; ways: Way[]; places: NamedPlace[]; greens: Green[] }> {
  // The squares arrive in any order. They are put together in a fixed one, so that a route always gets the same world.
  const squares = tilesAround(LEVEL, location, road).map((tile) => ({ tile, found: [] as Building[], ways: [] as Way[], places: [] as NamedPlace[], greens: [] as Green[] }));
  await inParallel(squares, async ({ tile: { zoom, x, y }, found, ways, places, greens }) => {
    const file = await load(zoom, x, y);
    if (!file) return;
    const shapes = readShapes(file, ["building", "poi", "transportation", "waterway", "place", "mountain_peak", "landcover", "landuse"]);
    const place = (point: { x: number; y: number }) => {
      const longitude = ((x + point.x) / 2 ** zoom) * 360 - 180;
      const latitude = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + point.y)) / 2 ** zoom))) * 180) / Math.PI;
      return toMetres(location, latitude, longitude);
    };
    const here: { middle: { east: number; north: number }; building: Building }[] = [];
    for (const { tags, parts } of shapes.get("building") ?? []) {
      if (tags.hide_3d) continue; // its parts are on the map too, each with its own height
      for (const part of parts) {
        const middle = middleOf(part);
        // Squares overlap a little. A building belongs to the one that has its middle.
        if (middle.x < 0 || middle.x >= 1 || middle.y < 0 || middle.y >= 1) continue;
        const corners = part.map(place);
        // Seen from above, y goes down on the map and up here. Courtyards go the other way round, and are left out.
        if (areaOf(corners) > -SMALLEST_M2) continue;
        here.push({ middle: place(middle), building: { corners: corners.reverse(), heightM: Number(tags.render_height ?? USUAL_HEIGHT_M), isChurch: false } });
      }
    }
    for (const { tags, parts } of shapes.get("poi") ?? []) {
      if (tags.class !== "place_of_worship" || tags.subclass !== "christian" || !parts[0]?.[0]) continue;
      const mark = place(parts[0][0]);
      const awayFrom = ({ middle }: (typeof here)[number]) => Math.hypot(middle.east - mark.east, middle.north - mark.north);
      const nearest = here.reduce<(typeof here)[number] | undefined>((a, b) => (a && awayFrom(a) <= awayFrom(b) ? a : b), undefined);
      if (nearest && awayFrom(nearest) < CHURCH_WITHIN_M) nearest.building.isChurch = true;
    }
    for (const { building } of here) found.push(building);
    for (const { tags, parts } of shapes.get("landcover") ?? []) {
      const kind = GREENS[String(tags.class)];
      if (kind) for (const part of parts) greens.push({ kind: MOWN.has(String(tags.subclass)) ? "lawn" : kind, corners: part.map(place) });
    }
    for (const [name, kind] of GROUNDS) {
      for (const { tags, parts } of shapes.get("landuse") ?? []) if (tags.class === name) for (const part of parts) greens.push({ kind, corners: part.map(place) });
    }
    for (const { tags, parts } of [...(shapes.get("place") ?? []), ...(shapes.get("mountain_peak") ?? [])]) {
      const [kind, at] = [NAMED[String(tags.class)], parts[0]?.[0]];
      const name = String(tags.name ?? "");
      if (!kind || !at || !name || name.length > LONGEST_NAME || at.x < 0 || at.x >= 1 || at.y < 0 || at.y >= 1) continue;
      const [latin, irish] = [tags["name:latin"], tags["name:ga"]].map((other) => (other && other !== name ? String(other) : undefined));
      places.push({ kind, name, ...(latin && !/\p{Script=Latin}/u.test(name) && { latin }), ...(irish && { irish }), ...place(at) });
    }
    for (const layer of ["transportation", "waterway"]) {
      for (const { isArea, tags, parts } of shapes.get(layer) ?? []) {
        const [kind, widthM] = layer === "waterway" ? (["water", WATERS[String(tags.class)]] as const) : (ROADS[String(tags.class)] ?? []);
        if (!kind || !widthM) continue;
        if (isArea) {
          // A square for who walks. Its outline is no road.
          if (kind === "path" && !tags.brunnel) for (const part of parts) greens.push({ kind: "square", corners: part.map(place) });
          continue;
        }
        const on = tags.brunnel === "bridge" || tags.brunnel === "tunnel" ? tags.brunnel : "land";
        const isPaved = kind === "track" ? tags.surface === "paved" : tags.surface !== "unpaved";
        for (const part of parts) for (const line of insideOf(part)) ways.push({ kind, widthM, on, line: line.map(place), ...(kind !== "water" && { isPaved }) });
      }
    }
  }, onProgress);
  return { buildings: squares.flatMap(({ found }) => found), ways: squares.flatMap(({ ways }) => ways), places: squares.flatMap(({ places }) => places), greens: squares.flatMap(({ greens }) => greens) };
}

const middleOf = (points: Shape["parts"][number]) => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length, y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});

/** The pieces of a line that belong to this square, and not to the one beside it. */
function insideOf(line: Shape["parts"][number]): Shape["parts"] {
  const pieces: Shape["parts"] = [];
  let isGoing = false;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const isInside = x >= 0 && x < 1 && y >= 0 && y < 1;
    if (isInside && isGoing) pieces.at(-1)!.push(b);
    else if (isInside) pieces.push([a, b]);
    isGoing = isInside;
  }
  return pieces;
}

/** The files of this map: under which name each is kept, and how to get it. The map is renewed every week, at a new address. What was saved before stays in use. */
export function streetFiles(mustKeep = false, signal?: AbortSignal): (zoom: number, x: number, y: number) => { url: string; load: () => Promise<Response | undefined> } {
  let address: Promise<string> | undefined;
  const findAddress = async () => {
    const answer = await fetch(STREETS, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]) });
    if (!answer.ok) throw new Error(`The map of buildings answered ${answer.status}`);
    const { tiles } = (await answer.json()) as { tiles: string[] };
    if (!tiles[0]?.startsWith(`${STREETS}/`)) throw new Error("The map of buildings has an unknown address");
    return tiles[0];
  };
  return (zoom, x, y) => {
    const url = `${STREETS}/${zoom}/${x}/${y}.pbf`;
    return { url, load: () => loadSaved(url, async () => {
      address ??= findAddress().catch((error: unknown) => {
        address = undefined; // so that it is asked again
        throw error;
      });
      return (await address).replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y));
    }, mustKeep, signal) };
  };
}

export function tileLoader(signal?: AbortSignal): LoadTile {
  const files = streetFiles(false, signal);
  return async (zoom, x, y) => {
    const answer = await files(zoom, x, y).load();
    return answer && new Uint8Array(await answer.arrayBuffer());
  };
}
