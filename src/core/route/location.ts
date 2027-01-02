// SPDX-License-Identifier: AGPL-3.0-or-later

/** Where on earth a route lies. */
export interface RouteLocation {
  /** Of the place that is 0 metres east and north. */
  latitude: number;
  longitude: number;
  /** Around the middle of the ride. A degree to the east is as many metres everywhere on a route as it is there. */
  middleLatitude: number;
  /** Of the start, such as "Italy", with its flag as an emoji. Absent in routes from before this was kept. */
  country?: string | undefined;
  flag?: string | undefined;
}

const METRES_PER_DEGREE = 111_195;
const eastPerDegree = ({ middleLatitude }: RouteLocation) => METRES_PER_DEGREE * Math.cos((middleLatitude * Math.PI) / 180);

export function toMetres(location: RouteLocation, latitude: number, longitude: number): { east: number; north: number } {
  const turn = ((longitude - location.longitude + 540) % 360) - 180; // the short way round
  return { east: turn * eastPerDegree(location), north: (latitude - location.latitude) * METRES_PER_DEGREE };
}

/** The exact opposite of toMetres(). */
export function toDegrees(location: RouteLocation, east: number, north: number): { latitude: number; longitude: number } {
  return { latitude: location.latitude + north / METRES_PER_DEGREE, longitude: location.longitude + east / eastPerDegree(location) };
}

/** Knows how high the real land is. */
export interface HeightMap {
  heightAt(latitude: number, longitude: number): number;
}

/** What covers a place, seen from above. `paved` is not on that map: it is the ground of a town (src/world/town.ts). */
export type Cover = "trees" | "shrubs" | "grass" | "crops" | "buildings" | "bare" | "snow" | "water" | "wetland" | "moss" | "paved";

/** Knows what covers the real land. */
export interface CoverMap {
  coverAt(latitude: number, longitude: number): Cover | undefined;
}
