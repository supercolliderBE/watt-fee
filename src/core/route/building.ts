// SPDX-License-Identifier: AGPL-3.0-or-later

/** A real building, in the metres of a route. */
export interface Building {
  /** Its outline, against the clock as seen from above. */
  corners: { east: number; north: number }[];
  heightM: number;
  isChurch: boolean;
}

/** In square metres. Positive if the corners go against the clock. */
export function areaOf(corners: Building["corners"]): number {
  return corners.reduce((sum, a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return sum + (a.east * b.north - b.east * a.north) / 2;
  }, 0);
}
