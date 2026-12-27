// SPDX-License-Identifier: AGPL-3.0-or-later
import { toDegrees, type HeightMap, type RouteLocation } from "../core/route/location.ts";

/** The real land around a route, in the metres of that route. */
export class Ground {
  /** Above this, snow stays all year. */
  readonly snowLineM: number;
  /** Above this, it is too cold for trees. */
  readonly treeLineM: number;
  private map: HeightMap;
  private location: RouteLocation;

  constructor(map: HeightMap, location: RouteLocation) {
    this.map = map;
    this.location = location;
    // A rough rule, which fits the Alps, Norway and the mountains near the equator.
    this.snowLineM = 5200 - 52 * Math.abs(location.middleLatitude);
    this.treeLineM = this.snowLineM - 750;
  }

  heightAt(east: number, north: number): number {
    const { latitude, longitude } = toDegrees(this.location, east, north);
    return this.map.heightAt(latitude, longitude);
  }
}
