// SPDX-License-Identifier: AGPL-3.0-or-later
import type { HeightMap, RouteLocation } from "../../core/route/location.ts";
import { inParallel, keyOf, levelsAt, loadPicture, onMap, PIXELS, tilesAround, wrapped, type Level } from "./map-pictures.ts";
import { SERVICES } from "./services.ts";

// Terrain Tiles: the heights of the whole earth as small square pictures, free and without a key.
// See https://registry.opendata.aws/terrain-tiles. The credits it asks for are in src/ui/credits.ts.
const SOURCE = `${SERVICES.heights}/terrarium`;

/** Fine heights around the road (about 25 m in Europe), and coarse ones for mountains far away. */
const LEVELS: readonly Level[] = [{ zoom: 12, aroundM: 3500 }, { zoom: 10, aroundM: 42_000 }];
/** In Antarctica the coarse map takes much land near the coast for the bottom of the sea. */
const ANTARCTIC_LEVELS: readonly Level[] = [{ zoom: 12, aroundM: 3500 }, { zoom: 11, aroundM: 14_000 }, { zoom: 10, aroundM: 42_000 }];
/** Closer to the pole, tiles are half as wide again. */
const POLAR_LEVELS: readonly Level[] = [{ zoom: 11, aroundM: 7000 }, { zoom: 8, aroundM: 42_000 }];

/** Gets the heights in one picture, row by row from the north-west. */
type LoadTile = (url: string) => Promise<Float32Array>;

/** The real land around a route. It is loaded before the ride, and does not change after that. */
export class TerrainTiles implements HeightMap {
  private tiles = new Map<number, Float32Array>();
  private levels: readonly Level[] = [];

  /** Loads all that a road needs. Fails if any part cannot be loaded. */
  static async around(
    location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void = () => {}, load: LoadTile = (url) => loadTile(url),
  ): Promise<TerrainTiles> {
    const map = new TerrainTiles();
    map.levels = location.latitude < -70 ? POLAR_LEVELS : location.latitude < -60 ? ANTARCTIC_LEVELS : levelsAt(LEVELS, location.latitude);
    const wanted = map.levels.flatMap((level) => tilesAround(level, location, road));
    await inParallel(wanted, async ({ zoom, x, y }) => {
      map.tiles.set(keyOf(zoom, x, y), await load(`${SOURCE}/${zoom}/${x}/${y}.png`));
    }, onProgress);
    return map;
  }

  heightAt(latitude: number, longitude: number): number {
    for (const { zoom } of this.levels) {
      const height = this.heightIn(zoom, latitude, longitude);
      if (height !== undefined) return height;
    }
    return 0;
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

export async function loadTile(url: string, signal?: AbortSignal): Promise<Float32Array> {
  const pixels = await loadPicture(url, signal);
  if (!pixels) throw new Error("The terrain service does not have this place");
  return heightsOf(pixels);
}

const LOWEST_M = -7; // the lowest polders. Lower is the bottom of the sea

/** Each colour of a pixel is a part of the height: 256 m, 1 m and 1/256 m, counted from -32768 m. */
export function heightsOf(pixels: Uint8ClampedArray): Float32Array {
  return Float32Array.from({ length: pixels.length / 4 }, (_, i) =>
    Math.max(LOWEST_M, pixels[i * 4]! * 256 + pixels[i * 4 + 1]! + pixels[i * 4 + 2]! / 256 - 32768));
}
