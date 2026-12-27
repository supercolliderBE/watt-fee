// SPDX-License-Identifier: AGPL-3.0-or-later
import { toDegrees, type HeightMap, type RouteLocation } from "../../core/route/location.ts";

// Terrain Tiles: the heights of the whole earth as small square pictures, free and without a key.
// See https://registry.opendata.aws/terrain-tiles. The credits it asks for are in src/ui/credits.ts.
const SOURCE = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium";
const SAVED_IN = "watt-fee-terrain";
const PIXELS = 256; // each way in a picture

interface Level { zoom: number; aroundM: number }
/** Fine heights around the road (about 25 m in Europe), and coarse ones for mountains far away. */
const [FINE, COARSE]: [Level, Level] = [{ zoom: 12, aroundM: 3500 }, { zoom: 10, aroundM: 42_000 }];
const AT_ONCE = 8;
const LONGEST_WAIT_MS = 20_000;

/** Gets the heights in one picture, row by row from the north-west. */
type LoadTile = (url: string) => Promise<Float32Array>;

/** The real land around a route. It is loaded before the ride, and does not change after that. */
export class TerrainTiles implements HeightMap {
  private tiles = new Map<number, Float32Array>();

  /** Loads all that a road needs. Fails if any part cannot be loaded. */
  static async around(
    location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void = () => {}, load: LoadTile = loadTile,
  ): Promise<TerrainTiles> {
    const map = new TerrainTiles();
    const wanted = [FINE, COARSE].flatMap((level) => tilesAround(level, location, road));
    let done = 0;
    const work = async () => {
      for (let next = wanted.shift(); next; next = wanted.shift()) {
        const { zoom, x, y } = next;
        map.tiles.set(keyOf(zoom, x, y), await load(`${SOURCE}/${zoom}/${x}/${y}.png`));
        onProgress(++done / (done + wanted.length));
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    return map;
  }

  /** Deletes the saved pictures, which show where someone's routes are. They are loaded again when needed. */
  static async forgetSaved(): Promise<void> {
    await caches.delete(SAVED_IN);
  }

  heightAt(latitude: number, longitude: number): number {
    return this.heightIn(FINE.zoom, latitude, longitude) ?? this.heightIn(COARSE.zoom, latitude, longitude) ?? 0;
  }

  /** Between the middles of the four pixels around a place. */
  private heightIn(zoom: number, latitude: number, longitude: number): number | undefined {
    const place = onMap(zoom, latitude, longitude);
    const [x, y] = [place.x * PIXELS - 0.5, place.y * PIXELS - 0.5];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [a, b, c, d] = [this.pixel(zoom, column, row), this.pixel(zoom, column + 1, row), this.pixel(zoom, column, row + 1), this.pixel(zoom, column + 1, row + 1)];
    if (a === undefined || b === undefined || c === undefined || d === undefined) return undefined;
    const [right, down] = [x - column, y - row];
    return (a * (1 - right) + b * right) * (1 - down) + (c * (1 - right) + d * right) * down;
  }

  private pixel(zoom: number, column: number, row: number): number | undefined {
    const [x, y] = [Math.floor(column / PIXELS), Math.floor(row / PIXELS)];
    return this.tiles.get(keyOf(zoom, wrapped(x, zoom), y))?.[(row - y * PIXELS) * PIXELS + column - x * PIXELS];
  }
}

const wrapped = (x: number, zoom: number) => ((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom;
const keyOf = (zoom: number, x: number, y: number) => (zoom * 2 ** 16 + x) * 2 ** 16 + y;

/** Where a place is on the map of the world, counted in tiles from the north-west. */
function onMap(zoom: number, latitude: number, longitude: number): { x: number; y: number } {
  const angle = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  return { x: ((longitude + 180) / 360) * 2 ** zoom, y: ((1 - Math.asinh(Math.tan(angle)) / Math.PI) / 2) * 2 ** zoom };
}

function tilesAround({ zoom, aroundM }: Level, location: RouteLocation, road: readonly { east: number; north: number }[]) {
  const found = new Map<number, { zoom: number; x: number; y: number }>();
  let last: { east: number; north: number } | undefined;
  for (const { east, north } of road) {
    if (last && Math.hypot(last.east - east, last.north - north) < aroundM / 10) continue;
    last = { east, north };
    const reach = aroundM * 1.1; // also covers the road up to the next place that is looked at
    const [low, high] = [-reach, reach].map((metres) => {
      const { latitude, longitude } = toDegrees(location, east + metres, north - metres);
      return onMap(zoom, latitude, longitude);
    }) as [{ x: number; y: number }, { x: number; y: number }];
    for (let x = Math.floor(low.x); x <= high.x; x++) {
      for (let y = Math.max(0, Math.floor(low.y)); y <= Math.min(2 ** zoom - 1, high.y); y++) {
        found.set(keyOf(zoom, wrapped(x, zoom), y), { zoom, x: wrapped(x, zoom), y });
      }
    }
  }
  return [...found.values()];
}

/** Loads one picture. It is then kept in this browser, so that the same route also works without internet. */
async function loadTile(url: string): Promise<Float32Array> {
  const saved = await caches.open(SAVED_IN).catch(() => undefined); // some browsers do not allow saving
  let answer = await saved?.match(url);
  if (!answer) {
    // No cookies and no address of this page are sent along.
    answer = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
    if (!answer.ok) throw new Error(`The terrain service answered ${answer.status}`);
    await saved?.put(url, answer.clone()).catch(() => {});
  }
  const picture = await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const pen = new OffscreenCanvas(PIXELS, PIXELS).getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(picture, 0, 0);
  picture.close();
  return heightsOf(pen.getImageData(0, 0, PIXELS, PIXELS).data);
}

const LOWEST_M = -7; // the lowest polders. Lower is the bottom of the sea

/** Each colour of a pixel is a part of the height: 256 m, 1 m and 1/256 m, counted from -32768 m. */
export function heightsOf(pixels: Uint8ClampedArray): Float32Array {
  return Float32Array.from({ length: pixels.length / 4 }, (_, i) =>
    Math.max(LOWEST_M, pixels[i * 4]! * 256 + pixels[i * 4 + 1]! + pixels[i * 4 + 2]! / 256 - 32768));
}
