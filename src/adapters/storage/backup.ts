// SPDX-License-Identifier: AGPL-3.0-or-later
import { isSavedRide, type SavedRide } from "../../core/ride/ride-recorder.ts";
import { isRoute, type Route } from "../../core/route/route.ts";
import { cleanRouteName, LONGEST_M } from "../../core/route/track.ts";

const FORMAT = "watt-fee-backup";
const VERSION = 1;
export const LARGEST_BACKUP_BYTES = 300_000_000;

/** Everything that the game keeps about a rider: what BrowserStorage has, their own routes, and their rides. */
export interface RiderData {
  data: Record<string, unknown>;
  routes: Route[];
  rides: SavedRide[];
}

/** Says in plain words why a file cannot be used. */
export class BackupProblem extends Error {}

/** The FIT file of a ride is written as text (base64). */
export const writeBackup = ({ data, routes, rides }: RiderData): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, data, routes, rides: rides.map((ride) => ({ ...ride, fit: toText(ride.fit) })) });

function toText(bytes: Uint8Array): string {
  let characters = "";
  for (const byte of bytes) characters += String.fromCharCode(byte);
  return btoa(characters);
}

/** Returns undefined for something that is not a complete ride. */
function readRide(value: unknown): SavedRide | undefined {
  try {
    const { fit, ...facts } = value as { fit: string };
    const ride = { ...facts, fit: Uint8Array.from(atob(fit), (character) => character.charCodeAt(0)) };
    return isSavedRide(ride) && ride.fit.length > 0 ? ride : undefined;
  } catch {
    return undefined;
  }
}

export function readBackup(text: string): RiderData {
  let file: { format?: unknown; version?: unknown; data?: unknown; routes?: unknown; rides?: unknown } | null = null;
  try {
    file = JSON.parse(text);
  } catch {
    // Not a file of the game: said below.
  }
  if (file?.format !== FORMAT) throw new BackupProblem("This is not a file with saved data from this game. Its name usually starts with “watt-fee-data”.");
  if (file.version !== VERSION) throw new BackupProblem("This file was made by a newer version of the game. Reload this page to get the newest version, and try again.");
  const { data, routes, rides = [] } = file; // the first files had no rides
  if (typeof data !== "object" || data === null || Array.isArray(data) || !Array.isArray(routes) || !Array.isArray(rides)) throw new BackupProblem("This file is damaged.");
  // A part of the routes would look like all of them.
  if (!routes.every(isOwnRoute)) throw new BackupProblem("A route in this file is damaged, so nothing was loaded.");
  const found = rides.flatMap((ride) => readRide(ride) ?? []);
  if (found.length < rides.length) throw new BackupProblem("A ride in this file is damaged, so nothing was loaded.");
  return { rides: found, data: data as RiderData["data"], routes: routes.map((route) => ({ ...route, name: cleanRouteName(route.name) })) };
}

/** Whether something from a file is a route that a rider can have made. */
export const isOwnRoute = (route: unknown): route is Route => isRoute(route) && lengthOf(route) <= 1.1 * LONGEST_M;

const lengthOf = ({ segments }: Route) => segments[0]!.points.reduce((sum, [east, north], i, all) => {
  const before = all[Math.max(0, i - 1)]!;
  return sum + Math.hypot(east - before[0], north - before[1]);
}, 0);
