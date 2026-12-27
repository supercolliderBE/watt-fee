// SPDX-License-Identifier: AGPL-3.0-or-later
import { areaOf, type Building } from "../../core/route/building.ts";
import { toMetres, type RouteLocation } from "../../core/route/location.ts";
import { inParallel, loadSaved, tilesAround, type Level } from "./map-pictures.ts";
import { readShapes, type Shape } from "./vector-tile.ts";

// Buildings of OpenStreetMap, from OpenFreeMap: free and without a key, but without a promise that it always works.
// See https://openfreemap.org. The credits it asks for are in src/ui/credits.ts.
const SOURCE = "https://tiles.openfreemap.org/planet";
const LEVEL: Level = { zoom: 14, aroundM: 600 };
const SMALLEST_M2 = 9;
const USUAL_HEIGHT_M = 8;
const CHURCH_WITHIN_M = 25; // of the place that is marked as a church

type LoadTile = (zoom: number, x: number, y: number) => Promise<Uint8Array | undefined>;

/** All buildings near a road. Fails if any part of the map cannot be loaded. */
export async function buildingsAround(
  location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void = () => {}, load: LoadTile = tileLoader(),
): Promise<Building[]> {
  const found: Building[] = [];
  await inParallel(tilesAround(LEVEL, location, road), async ({ zoom, x, y }) => {
    const file = await load(zoom, x, y);
    if (!file) return;
    const shapes = readShapes(file, ["building", "poi"]);
    const place = (point: { x: number; y: number }) => {
      const longitude = ((x + point.x) / 2 ** zoom) * 360 - 180;
      const latitude = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + point.y)) / 2 ** zoom))) * 180) / Math.PI;
      return toMetres(location, latitude, longitude);
    };
    const here: { middle: { east: number; north: number }; building: Building }[] = [];
    for (const { tags, parts } of shapes.get("building") ?? []) {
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
    found.push(...here.map(({ building }) => building));
  }, onProgress);
  return found;
}

const middleOf = (points: Shape["parts"][number]) => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length, y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});

/** The map is renewed every week, at a new address. What was saved before stays in use. */
function tileLoader(): LoadTile {
  let address: Promise<string> | undefined;
  const findAddress = async () => {
    const answer = await fetch(SOURCE, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) throw new Error(`The map of buildings answered ${answer.status}`);
    const { tiles } = (await answer.json()) as { tiles: string[] };
    if (!tiles[0]?.startsWith(`${SOURCE}/`)) throw new Error("The map of buildings has an unknown address");
    return tiles[0];
  };
  return async (zoom, x, y) => {
    const answer = await loadSaved(`${SOURCE}/${zoom}/${x}/${y}.pbf`, async () =>
      (await (address ??= findAddress())).replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y)));
    return answer && new Uint8Array(await answer.arrayBuffer());
  };
}
