// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Building } from "../core/route/building.ts";
import type { Way } from "../core/route/way.ts";
import { climateAt, type Climate } from "./climate.ts";
import { toDegrees, toMetres, type Cover, type CoverMap, type HeightMap, type RouteLocation } from "../core/route/location.ts";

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

  /** Real buildings, roads and rivers near the road, if they are known. */
  readonly buildings: readonly Building[] | undefined;
  readonly ways: readonly Way[] | undefined;

  /** Without `covers`, what grows where is made up. Without `streets`, there are a few made-up farms. */
  constructor(map: HeightMap, location: RouteLocation, covers?: CoverMap, streets?: { buildings: readonly Building[]; ways: readonly Way[] }) {
    this.buildings = streets?.buildings;
    this.ways = streets?.ways;
    this.covers = covers;
    this.map = map;
    this.location = location;
    this.climate = climateAt(location.middleLatitude, location.longitude);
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
    return height < 0 && this.coverAt(east, north) === "water" ? 0 : height;
  }

  coverAt(east: number, north: number): Cover | undefined {
    if (!this.covers) return undefined;
    const { latitude, longitude } = toDegrees(this.location, east, north);
    // The map of what covers the land ends a little way out at sea.
    return this.covers.coverAt(latitude, longitude) ?? (this.map.heightAt(latitude, longitude) <= 0 ? "water" : undefined);
  }
}
