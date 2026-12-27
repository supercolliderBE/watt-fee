// SPDX-License-Identifier: AGPL-3.0-or-later
import tour2026 from "../../routes/tour-2026/collection.json";
import type { RouteCollection } from "../core/route/collection.ts";
import { isRoute, type Route } from "../core/route/route.ts";

/** Routes that belong together. See routes/README.md. */
export const COLLECTIONS: RouteCollection[] = [tour2026];

/** Gets a route of a collection. These are long, so each is only loaded when someone rides it. */
export async function loadFromCollection(id: string | undefined): Promise<Route | undefined> {
  if (!COLLECTIONS.some(({ routes }) => routes.some((route) => route.id === id))) return undefined;
  const file: { default: unknown } = await import(`../../routes/tour-2026/${id}.json`);
  return isRoute(file.default) ? file.default : undefined;
}
