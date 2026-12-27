// SPDX-License-Identifier: AGPL-3.0-or-later

/** A real road, path or river near a route, in the metres of that route. */
export interface Way {
  kind: "street" | "track" | "path" | "water";
  widthM: number;
  line: { east: number; north: number }[];
  on: "land" | "bridge" | "tunnel";
  /** Absent for water. The map does not know more than this. */
  isPaved?: boolean;
}
