// SPDX-License-Identifier: AGPL-3.0-or-later
import { isRoute, type Route } from "../../core/route/route.ts";
import { cleanRouteName, LONGEST_M } from "../../core/route/track.ts";

const FORMAT = "watt-fee-backup";
const VERSION = 1;
export const LARGEST_BACKUP_BYTES = 300_000_000;

/** Everything that the game keeps about a rider: what BrowserStorage has, and their own routes. */
export interface RiderData {
  data: Record<string, unknown>;
  routes: Route[];
}

/** Says in plain words why a file cannot be used. */
export class BackupProblem extends Error {}

export const writeBackup = ({ data, routes }: RiderData): string => JSON.stringify({ format: FORMAT, version: VERSION, data, routes });

export function readBackup(text: string): RiderData {
  let file: { format?: unknown; version?: unknown; data?: unknown; routes?: unknown } | null = null;
  try {
    file = JSON.parse(text);
  } catch {
    // Not a file of the game: said below.
  }
  if (file?.format !== FORMAT) throw new BackupProblem("This is not a file with saved data from this game. Its name usually starts with “watt-fee-data”.");
  if (file.version !== VERSION) throw new BackupProblem("This file was made by a newer version of the game. Reload this page to get the newest version, and try again.");
  const { data, routes } = file;
  if (typeof data !== "object" || data === null || Array.isArray(data) || !Array.isArray(routes)) throw new BackupProblem("This file is damaged.");
  // A part of the routes would look like all of them.
  if (!routes.every(isOwnRoute)) throw new BackupProblem("A route in this file is damaged, so nothing was loaded.");
  return { data: data as RiderData["data"], routes: routes.map((route) => ({ ...route, name: cleanRouteName(route.name) })) };
}

/** Whether something from a file is a route that a rider can have made. */
export const isOwnRoute = (route: unknown): route is Route => isRoute(route) && lengthOf(route) <= 1.1 * LONGEST_M;

const lengthOf = ({ segments }: Route) => segments[0]!.points.reduce((sum, [east, north], i, all) => {
  const before = all[Math.max(0, i - 1)]!;
  return sum + Math.hypot(east - before[0], north - before[1]);
}, 0);
