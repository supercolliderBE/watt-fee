// SPDX-License-Identifier: AGPL-3.0-or-later

/** A real park, lawn or wood, in the metres of a route. */
export interface Green {
  kind: "grass" | "trees";
  corners: { east: number; north: number }[];
}
