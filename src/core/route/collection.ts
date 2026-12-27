// SPDX-License-Identifier: AGPL-3.0-or-later

/** What the menu shows of a route. A long route itself is only loaded to ride it. */
export interface RouteSummary {
  id: string;
  name: string;
  /** Only for routes that are also shown by country. */
  country?: string;
  lengthM: number;
  climbM: number;
  /** At equal distances, from the start to the finish. */
  heights: number[];
}

/** Routes that belong together, in their own order. */
export interface RouteCollection {
  name: string;
  about: string;
  routes: RouteSummary[];
}
