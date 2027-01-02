// SPDX-License-Identifier: AGPL-3.0-or-later
import { CoverTiles, ownCover } from "../adapters/terrain/cover-tiles.ts";
import { loadPicture, useMapsFrom } from "../adapters/terrain/map-pictures.ts";
import { streetMapAround, tileLoader } from "../adapters/terrain/street-map.ts";
import { loadTile, TerrainTiles } from "../adapters/terrain/terrain-tiles.ts";
import { Road, type Route } from "../core/route/route.ts";
import { Ground } from "../world/ground.ts";

if (globalThis.location?.protocol === "watt-fee:") useMapsFrom("maps/"); // the desktop app brings the maps of all routes in the game

/** The maps of the real land around a route, which load while the rider still does something else. */
export class Land {
  readonly route: Route;
  /** From 0 to 1. */
  part = 0;
  /** What is loading now. */
  what = "land";
  /** Whether a part of it is missing, so that it is worth to try again. What did arrive is kept, and not asked again. */
  hasFailed = false;
  private readonly parts = [0, 0, 0];
  private readonly stopper = new AbortController();
  private readonly isBuiltIn: boolean;
  private readonly maps: Promise<(() => Ground) | undefined>;

  private readonly log: (line: string) => void;

  /** `isBuiltIn`: the route comes with the game. */
  constructor(route: Route, isBuiltIn: boolean, log: (line: string) => void) {
    this.route = route;
    this.isBuiltIn = isBuiltIn;
    this.log = log;
    this.maps = this.load();
  }

  /** The land once everything has arrived. Undefined if there are no real hills. */
  async ground(): Promise<Ground | undefined> {
    return (await this.maps)?.();
  }

  /** For when another route is chosen: asks for nothing more. */
  stop(): void {
    this.stopper.abort();
  }

  private async load(): Promise<(() => Ground) | undefined> {
    const { location, segments } = this.route;
    if (!location) {
      this.part = 1;
      return undefined;
    }
    const { signal } = this.stopper;
    const { drawn } = new Road(segments[0]!.points, segments[0]!.isLoop);
    const failed = (what: string) => (error: unknown) => {
      this.hasFailed = true;
      if (!signal.aborted) this.log(`${what} could not be loaded: ${error}`);
      return undefined;
    };
    // Without the map of woods and water there are still real hills.
    const [hills, covers, streets] = await Promise.all([
      TerrainTiles.around(location, drawn, this.show(0), (url) => loadTile(url, signal)).catch(failed("The real land")),
      CoverTiles.around(location, drawn, this.show(1), (url) => loadPicture(url, signal, this.isBuiltIn ? async () => ownCover(url) : undefined)).catch(failed("The real woods and water")),
      streetMapAround(location, drawn, this.show(2), tileLoader(signal)).catch(failed("The real buildings, side roads and rivers")),
    ]);
    this.part = 1;
    return hills && (() => new Ground(hills, location, covers, streets));
  }

  private show(which: number) {
    return (part: number) => {
      this.parts[which] = part;
      this.part = this.parts.reduce((a, b) => a + b) / this.parts.length;
      this.what = ["hills", "woods and water", "villages and side roads"][this.parts.findIndex((one) => one < 1)] ?? "land";
    };
  }
}

/** Loads the route that the rider chose, and starts on its land, while they are still on the page before the ride. */
export class LandAhead {
  /** Undefined until the route itself is there. */
  land: Land | undefined;
  private id: string | undefined;

  private readonly find: (id: string) => Promise<Route | undefined>;
  private readonly isBuiltIn: (id: string) => boolean;
  private readonly log: (line: string) => void;

  constructor(find: (id: string) => Promise<Route | undefined>, isBuiltIn: (id: string) => boolean, log: (line: string) => void) {
    this.find = find;
    this.isBuiltIn = isBuiltIn;
    this.log = log;
  }

  /** Stops with any other route. What failed is tried again. Undefined if the route is not there, or another was chosen meanwhile. */
  async load(id: string): Promise<Land | undefined> {
    if (this.id !== id) this.stop();
    this.id = id;
    const isGood = () => this.land !== undefined && !this.land.hasFailed;
    if (isGood()) return this.land;
    const route = await this.find(id).catch((error: unknown) => {
      this.log(`The route could not be loaded: ${error}`);
      return undefined;
    });
    if (this.id !== id) return undefined;
    if (isGood()) return this.land; // it was asked twice
    this.land?.stop();
    this.land = route ? new Land(route, this.isBuiltIn(id), this.log) : undefined;
    return this.land;
  }

  stop(): void {
    this.land?.stop();
    this.land = undefined;
    this.id = undefined;
  }
}
