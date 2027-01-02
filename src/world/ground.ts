// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Building } from "../core/route/building.ts";
import type { Green } from "../core/route/green.ts";
import type { NamedPlace } from "../core/route/named-place.ts";
import type { Way } from "../core/route/way.ts";
import { climateAt, type Climate } from "./climate.ts";
import { noise } from "./random.ts";
import { toDegrees, toMetres, type Cover, type CoverMap, type HeightMap, type RouteLocation } from "../core/route/location.ts";

/** Closer to the South Pole than this, there is ice on the sea for most of the year. */
const FROZEN_FROM = -70;
const FALSE_COAST = { highestM: 300, reachM: 3000, stepM: 100, cellM: 40 };

/** The real land around a route, in the metres of that route. */
export class Ground {
  /** Above this, snow stays all year. */
  readonly snowLineM: number;
  /** Above this, it is too cold for trees. */
  readonly treeLineM: number;
  readonly climate: Climate;
  private map: HeightMap;
  readonly location: RouteLocation;
  private covers: CoverMap | undefined;
  private seas = new Map<string, boolean>();

  /** Real buildings, roads and rivers near the road, if they are known. */
  readonly buildings: readonly Building[] | undefined;
  readonly ways: readonly Way[] | undefined;
  /** Villages, passes and mountains. */
  readonly places: readonly NamedPlace[];
  /** Parks, lawns and woods. */
  readonly greens: readonly Green[];

  /** Without `covers`, what grows where is made up. Without `streets`, there are a few made-up farms. */
  constructor(map: HeightMap, location: RouteLocation, covers?: CoverMap, streets?: { buildings: readonly Building[]; ways: readonly Way[]; places?: readonly NamedPlace[]; greens?: readonly Green[] }) {
    this.buildings = streets?.buildings;
    this.ways = streets?.ways;
    this.places = streets?.places ?? [];
    this.greens = streets?.greens ?? [];
    this.covers = covers;
    this.map = map;
    this.location = location;
    this.climate = climateAt(location.middleLatitude, location.longitude);
    const { climate } = this;
    // Near the poles it is a matter of climate, not of height. Below the line for trees, there would be some.
    if (climate === "arctic" || climate === "antarctic") {
      this.snowLineM = climate === "arctic" ? 350 : 0;
      this.treeLineM = this.snowLineM - 800;
      return;
    }
    // A rough rule, which fits the Alps, Norway and the mountains near the equator.
    this.snowLineM = 5200 - 52 * Math.abs(location.middleLatitude);
    this.treeLineM = this.snowLineM - 750;
  }

  /** Whether it is known what covers the land. */
  get hasCovers(): boolean {
    return this.covers !== undefined;
  }

  /** Where a place on earth is, in the metres of the route. */
  placeOf(latitude: number, longitude: number): { east: number; north: number } {
    return toMetres(this.location, latitude, longitude);
  }

  heightAt(east: number, north: number): number {
    const { latitude, longitude } = toDegrees(this.location, east, north);
    const height = this.map.heightAt(latitude, longitude);
    // The map of heights also has the bottom of the sea.
    if (height < 0) return this.climate === "antarctic" || this.coverAt(east, north) === "water" ? 0 : height;
    return height > 0 && height < FALSE_COAST.highestM && this.isSea(east, north) ? 0 : height;
  }

  /** Where the map of the land joins that of the bottom of the sea, it has cliffs in the water. So water is sea if the way to the open sea is straight, and all water. */
  private isSea(east: number, north: number): boolean {
    if (!this.covers || this.coverAt(east, north) !== "water") return false;
    const [column, row] = [Math.round(east / FALSE_COAST.cellM), Math.round(north / FALSE_COAST.cellM)];
    const key = `${column} ${row}`;
    const known = this.seas.get(key);
    if (known !== undefined) return known;
    const isSea = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some((angle) => {
      for (let away = FALSE_COAST.stepM; away <= FALSE_COAST.reachM; away += FALSE_COAST.stepM) {
        const [x, y] = [column * FALSE_COAST.cellM + Math.cos(angle) * away, row * FALSE_COAST.cellM + Math.sin(angle) * away];
        if (this.coverAt(x, y) !== "water") return false;
        const { latitude, longitude } = toDegrees(this.location, x, y);
        if (this.map.heightAt(latitude, longitude) < 0) return true;
      }
      return false;
    });
    this.seas.set(key, isSea);
    return isSea;
  }

  coverAt(east: number, north: number): Cover | undefined {
    if (!this.covers) return undefined;
    const { latitude, longitude } = toDegrees(this.location, east, north);
    // The map of what covers the land ends a little way out at sea.
    const known = this.covers.coverAt(latitude, longitude);
    if (known) return known;
    const height = this.map.heightAt(latitude, longitude);
    if (height <= 0) return latitude < FROZEN_FROM ? "snow" : "water";
    // No map of what covers the land has Antarctica: snow, with bare ground here and there near the sea.
    return this.climate === "antarctic" ? (height < 150 && noise(3, east / 90, north / 90) + 0.4 * noise(4, east / 25, north / 25) > 0.25 ? "bare" : "snow") : undefined;
  }
}
