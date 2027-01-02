// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Cover, CoverMap, RouteLocation } from "../../core/route/location.ts";
import { fileOfMap, inParallel, keyOf, levelsAt, loadPicture, onMap, PIXELS, tilesAround, wrapped, type Level } from "./map-pictures.ts";
import { SERVICES } from "./services.ts";

// ESA WorldCover: what covers the land, seen by satellites in 2021, for every 10 m. The map is ESA's. Microsoft's
// Planetary Computer cuts it into pictures, free and without a key, but does not promise that it always works.
// See https://esa-worldcover.org. The credits it asks for are in src/ui/credits.ts.
const SOURCE = `${SERVICES.cover}/api/data/v1/item/tiles/WebMercatorQuad`;
const SHEET_DEGREES = 3; // the map comes in sheets of this size, named after their south-west corner

/** Fine around the road, and coarse further away. */
const LEVELS: readonly Level[] = [{ zoom: 13, aroundM: 1500 }, { zoom: 10, aroundM: 42_000 }];

/** The colours of the map. */
const COLORS: [color: number, cover: Cover][] = [
  [0x006400, "trees"], [0xffbb22, "shrubs"], [0xffff4c, "grass"], [0xf096ff, "crops"], [0xfa0000, "buildings"], [0xb4b4b4, "bare"],
  [0xf0f0f0, "snow"], [0x0064c8, "water"], [0x0096a0, "wetland"], [0x00cf75, "trees"], [0xfae6a0, "moss"],
];
const COVERS = COLORS.map(([, cover]) => cover);
const NUMBERS = new Map(COLORS.map(([color], i) => [color, i + 1]));

/**
 * Where the game itself has a picture: in the folder public/covers, which tools/get-maps.ts fills for all routes that come with
 * the game. The service can take half a minute for a place that nobody asked for lately, and this map never changes.
 */
export const ownCover = (url: string): string => `covers/${fileOfMap(url).replace(/^.*WebMercatorQuad\//, "").replace("@1x.png", "")}.png`;

type LoadPicture = (url: string) => Promise<Uint8ClampedArray | undefined>;

/** What covers the real land around a route. It is loaded before the ride, and does not change after that. */
export class CoverTiles implements CoverMap {
  /** For each pixel, its place in COVERS plus 1, or 0 if it is not known. */
  private tiles = new Map<number, Uint8Array>();
  private levels: readonly Level[] = [];

  static async around(
    location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void = () => {}, load: LoadPicture = (url) => loadPicture(url),
  ): Promise<CoverTiles> {
    const map = new CoverTiles();
    if (location.latitude > -60) map.levels = levelsAt(LEVELS, location.latitude); // it does not have Antarctica
    const wanted = map.levels.flatMap((level) => tilesAround(level, location, road)).flatMap((tile) => sheetsOf(tile).map((sheet) => ({ ...tile, sheet })));
    await inParallel(wanted, async ({ zoom, x, y, sheet }) => {
      const pixels = await load(`${SOURCE}/${zoom}/${x}/${y}@1x.png?collection=esa-worldcover&item=ESA_WorldCover_10m_2021_v200_${sheet}&assets=map&colormap_name=esa-worldcover`);
      if (!pixels) return;
      const key = keyOf(zoom, x, y);
      const covers = map.tiles.get(key) ?? new Uint8Array(PIXELS ** 2);
      map.tiles.set(key, covers);
      // Two sheets can meet in one picture. Each leaves the part of the other empty.
      for (let i = 0; i < covers.length; i++) covers[i] ||= NUMBERS.get((pixels[i * 4]! << 16) | (pixels[i * 4 + 1]! << 8) | pixels[i * 4 + 2]!) ?? 0;
    }, onProgress);
    return map;
  }

  coverAt(latitude: number, longitude: number): Cover | undefined {
    for (const { zoom } of this.levels) {
      const { x, y } = onMap(zoom, latitude, longitude);
      const [column, row] = [Math.floor(x), Math.floor(y)];
      const tile = this.tiles.get(keyOf(zoom, wrapped(column, zoom), row));
      const cover = tile && COVERS[tile[Math.floor((y - row) * PIXELS) * PIXELS + Math.floor((x - column) * PIXELS)]! - 1];
      if (cover) return cover;
    }
    return undefined;
  }
}

/** The names of all sheets that a picture touches, such as "N45E009". */
function sheetsOf({ zoom, x, y }: { zoom: number; x: number; y: number }): string[] {
  const longitudeOf = (column: number) => (column / 2 ** zoom) * 360 - 180;
  const latitudeOf = (row: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / 2 ** zoom))) * 180) / Math.PI;
  const start = (degrees: number) => Math.floor(degrees / SHEET_DEGREES) * SHEET_DEGREES;
  const inside = 1e-6; // a sheet that only touches the edge is not needed
  const name = (value: number, [plus, minus]: string, digits: number) => `${value < 0 ? minus : plus}${String(Math.abs(value)).padStart(digits, "0")}`;
  const found: string[] = [];
  for (let south = start(latitudeOf(y + 1) + inside); south < latitudeOf(y) - inside; south += SHEET_DEGREES) {
    for (let west = start(longitudeOf(x) + inside); west < longitudeOf(x + 1) - inside; west += SHEET_DEGREES) found.push(name(south, "NS", 2) + name(west, "EW", 3));
  }
  return found;
}
