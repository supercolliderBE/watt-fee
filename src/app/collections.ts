// SPDX-License-Identifier: AGPL-3.0-or-later
import tour2026 from "../../routes/tour-2026/collection.json";
import type { RouteCollection } from "../core/route/collection.ts";
import { isRoute, type Route } from "../core/route/route.ts";
import { FAMOUS_ROUTES } from "./famous-routes.ts";

/** Climbs that are also in the list of countries. From the east to the west. */
const ALPS = [
  "grossglockner", "pordoi", "timmelsjoch", "stelvio", "gavia", "mortirolo", "tremola", "furka", "grimsel", "susten",
  "great-st-bernard", "iseran", "galibier", "izoard", "alpe-dhuez", "bonette",
];

/** Routes that belong together. See routes/README.md. */
export const COLLECTIONS: RouteCollection[] = [
  tour2026,
  {
    name: "Giants of the Alps",
    about: `The ${ALPS.length} great climbs of the Alps, from the Grossglockner in Austria to the Bonette in the south of France.`,
    routes: ALPS.map((id) => FAMOUS_ROUTES.find((route) => route.id === `famous-${id}`)!),
  },
];

/** Gets a stage of the French Grand Tour. These are long, so each is only loaded when someone rides it. */
export async function loadStage(id: string | undefined): Promise<Route | undefined> {
  if (!tour2026.routes.some((route) => route.id === id)) return undefined;
  const file: { default: unknown } = await import(`../../routes/tour-2026/${id}.json`);
  return isRoute(file.default) ? file.default : undefined;
}
