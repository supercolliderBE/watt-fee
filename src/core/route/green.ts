// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A real piece of land, in the metres of a route: a meadow, a wood, a lawn that is mown (parks, gardens, school grounds),
 * a sports field, or a square with paving.
 */
export interface Green {
  kind: "grass" | "trees" | "lawn" | "pitch" | "square";
  corners: { east: number; north: number }[];
}
