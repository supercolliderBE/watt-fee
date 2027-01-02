// SPDX-License-Identifier: AGPL-3.0-or-later
import { LARGEST_FILE_BYTES, readGpx } from "../adapters/files/gpx.ts";
import type { Riders } from "../adapters/storage/riders.ts";
import { forgetMaps } from "../adapters/terrain/saved-maps.ts";
import type { Route } from "../core/route/route.ts";
import { RouteProblem, routeFromTrack } from "../core/route/track.ts";
import type { LobbyState } from "../ui/lobby.ts";
import { showRouteMenu, summaryOfOwn } from "../ui/route-menu.ts";
import { COLLECTIONS, loadStage } from "./collections.ts";
import { DEFAULT_ROUTE_ID, FAMOUS_ROUTES, loadFamous } from "./famous-routes.ts";
import { LandAhead } from "./land.ts";
import { offlineRoutes } from "./offline.ts";
import { withCountry } from "./with-country.ts";

const STANDARD = FAMOUS_ROUTES.find(({ id }) => id === DEFAULT_ROUTE_ID)!;
const BUILT_IN = [...FAMOUS_ROUTES, ...COLLECTIONS.flatMap(({ routes }) => routes)];
const isBuiltIn = (id: string) => BUILT_IN.some((one) => one.id === id);

export const countryOf = ({ location }: Route) => location?.country;

interface Deps {
  table: ReturnType<Riders["routes"]>;
  isGameKept: Promise<boolean>;
  log(line: string): void;
  /** Puts what was changed in the shared folder. */
  share(): void;
}

/** The routes in the game and those of the rider, and the one for the ride. */
export class Routes {
  chosen: LobbyState["route"];
  /** The land of the chosen route, which already loads before the ride. */
  readonly ahead: LandAhead;
  private readonly own: Route[];
  private readonly deps: Deps;

  /** Starts with the route that was chosen last, or with the standard one if it is gone. */
  static async load(deps: Deps, chosenId: string | undefined): Promise<Routes> {
    const own = await deps.table.list().then((routes) => Promise.all(routes.map(withCountry))).catch((error: unknown): Route[] => {
      deps.log(`Saved routes could not be read: ${error}`);
      return [];
    });
    return new Routes(own, deps, chosenId);
  }

  private constructor(own: Route[], deps: Deps, chosenId: string | undefined) {
    this.own = own;
    this.deps = deps;
    this.chosen = this.summaryOf(chosenId);
    this.ahead = new LandAhead((id) => this.find(id), isBuiltIn, deps.log);
  }

  choose(id: string): void {
    this.chosen = this.summaryOf(id);
    void this.ahead.load(id);
  }

  /** Shows the menu with all routes. Returns a function that goes back to its first page. */
  showMenu(panel: HTMLElement, { isRiding, isBusy, ride }: { isRiding(): boolean; isBusy(): boolean; ride(id: string): void }): () => void {
    const { table, share, log, isGameKept } = this.deps;
    return showRouteMenu(panel, FAMOUS_ROUTES, STANDARD, this.own, COLLECTIONS, () => this.chosen, {
      read: async (file) => {
        if (file.size > LARGEST_FILE_BYTES) throw new RouteProblem("This file is too large to be a normal ride.");
        const { name, points } = readGpx(await file.text());
        const seed = crypto.getRandomValues(new Uint16Array(1))[0]!;
        const { route, hasHeights } = routeFromTrack(points, name ?? file.name.replace(/\.\w+$/, ""), crypto.randomUUID(), seed);
        return { route: await withCountry(route), hasHeights };
      },
      save: async (made) => {
        await table.save(made);
        share();
      },
      remove: async ({ id }) => {
        await table.remove(id);
        share();
        if (!isRiding() && this.chosen.id === id) this.ahead.stop(); // or its maps would still arrive after they are deleted
        await forgetMaps([id]).catch((error: unknown) => log(`Saved land was not deleted: ${error}`));
      },
      countryOf,
      isRiding,
      ride: ({ id }) => ride(id),
      isBusy,
      offline: offlineRoutes((id) => this.find(id), isBuiltIn, isGameKept),
    });
  }

  /** How long the route with this name is, if it is still there. */
  lengthOf(name: string): number | undefined {
    return (this.own.map(summaryOfOwn).find((one) => one.name === name) ?? BUILT_IN.find((one) => one.name === name))?.lengthM;
  }

  private async find(id: string): Promise<Route | undefined> {
    return this.own.find((one) => one.id === id) ?? (await loadStage(id)) ?? (await loadFamous(id));
  }

  /** What the page before the ride tells about a route. */
  private summaryOf(id: string | undefined): LobbyState["route"] {
    const own = this.own.find((one) => one.id === id);
    if (own) return { ...summaryOfOwn(own), country: countryOf(own) };
    return BUILT_IN.find((one) => one.id === id) ?? STANDARD;
  }
}
