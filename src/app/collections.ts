// SPDX-License-Identifier: AGPL-3.0-or-later
import rhine from "../../routes/rhine/collection.json";
import tour2026 from "../../routes/tour-2026/collection.json";
import type { RouteCollection } from "../core/route/collection.ts";
import { isRoute, type Route } from "../core/route/route.ts";
import { FAMOUS_ROUTES } from "./famous-routes.ts";

/** Climbs that are also in the list of countries. From the east to the west. */
const ALPS = [
  "grossglockner", "pordoi", "timmelsjoch", "stelvio", "gavia", "mortirolo", "tremola", "furka", "grimsel", "susten",
  "great-st-bernard", "iseran", "galibier", "izoard", "alpe-dhuez", "bonette",
];

/** The order of a day in Flanders, and then one in the north of France. */
const COBBLES = [
  "molenberg", "haaghoek", "eikenberg", "mariaborrestraat", "taaienberg", "koppenberg", "paterberg", "oude-kwaremont", "muur", "bosberg",
  "arenberg", "mons-en-pevele", "carrefour-de-larbre",
];

/** Round the world to the west, from Italy. */
const VOLCANOES = ["vesuvius", "etna", "teide", "haleakala", "kilauea", "hakone", "fuji", "norikura", "aso"];

const famous = (ids: string[]) => ids.map((id) => FAMOUS_ROUTES.find((route) => route.id === `famous-${id}`)!);

/** Routes that belong together. See routes/README.md. */
export const COLLECTIONS: RouteCollection[] = [
  tour2026,
  {
    name: "Giants of the Alps",
    about: `The ${ALPS.length} great climbs of the Alps, from the Grossglockner in Austria to the Bonette in the south of France.`,
    routes: famous(ALPS),
  },
  {
    name: "Cobbled classics",
    about: "The steep cobbled climbs of Flanders and the rough farm roads of northern France. Short, and hard on your legs. On a Tacx Neo you can feel the stones.",
    routes: famous(COBBLES),
  },
  {
    name: "Volcanoes of the world",
    about: "Nine roads on volcanoes in Italy, Spain, Hawaii and Japan. The roads and mountains are real. The streams of lava are ours: most of these volcanoes are asleep.",
    routes: famous(VOLCANOES),
  },
  rhine,
];

const has = ({ routes }: RouteCollection, id: string | undefined) => routes.some((route) => route.id === id);

/** Gets a stage of a long trip. These are long, so each is only loaded when someone rides it. */
export async function loadStage(id: string | undefined): Promise<Route | undefined> {
  const file: { default: unknown } | undefined = has(tour2026, id) ? await import(`../../routes/tour-2026/${id}.json`) : has(rhine, id) ? await import(`../../routes/rhine/${id}.json`) : undefined;
  return isRoute(file?.default) ? file.default : undefined;
}
