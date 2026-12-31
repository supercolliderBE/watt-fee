// SPDX-License-Identifier: AGPL-3.0-or-later
import summary from "../../routes/famous/summary.json";
import type { RouteSummary } from "../core/route/collection.ts";
import { unpackRoute } from "../core/route/packed.ts";
import type { Route } from "../core/route/route.ts";

/** Real roads that come with the game, at least five for each country. See routes/README.md. */
export const FAMOUS_ROUTES: RouteSummary[] = summary;

/** Short, not too steep, and beside the sea. */
export const DEFAULT_ROUTE_ID = "famous-chapmans-peak";

/** Gets one of these routes. Each is only loaded when someone rides it. */
export async function loadFamous(id: string | undefined): Promise<Route | undefined> {
  if (!FAMOUS_ROUTES.some((route) => route.id === id)) return undefined;
  const file: { default: unknown } = await import(`../../routes/${id!.replace("famous-", "")}.json`);
  return unpackRoute(file.default);
}
