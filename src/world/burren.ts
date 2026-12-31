// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Cover, RouteLocation } from "../core/route/location.ts";
import { noise } from "./random.ts";

/** Hills of bare grey limestone in the west of Ireland. */
const BOX = { south: 52.9, north: 53.2, west: -9.5, east: -8.85 };

export const isInBurren = ({ middleLatitude, longitude }: RouteLocation): boolean =>
  middleLatitude > BOX.south && middleLatitude < BOX.north && longitude > BOX.west && longitude < BOX.east;

/** How much more, or less, of it there is than usual. A map from a satellite calls much of it grass. */
const MORE: Partial<Record<Cover, number>> = { bare: 0.8, moss: 0.4, shrubs: 0.15, crops: -0.3, trees: -0.3, buildings: -0.5, wetland: -1, water: -2 };

/** Which part of the ground is bare rock, from 0 to 1. Low down there are fields with some between them, and the hills are grey. */
export function limestoneAt(east: number, north: number, height: number, cover: Cover | undefined): number {
  const patches = 0.6 * noise(311, east / 95, north / 95) + 0.4 * noise(312, east / 27, north / 27);
  const part = 0.26 + 0.55 * Math.min(1, Math.max(0, (height - 25) / 110)) + 0.75 * patches + (MORE[cover ?? "grass"] ?? 0);
  return Math.min(1, Math.max(0, part));
}
