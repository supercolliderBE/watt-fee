// SPDX-License-Identifier: AGPL-3.0-or-later
import { isSavedRide, type SavedRide } from "../../core/ride/ride-recorder.ts";
import { isProfile } from "../../core/profile.ts";
import { cleanRouteName } from "../../core/route/track.ts";
import { isOwnRoute, writeBackup } from "./backup.ts";
import type { DataFolder } from "./data-folder.ts";
import { isObject, isRemoved, isSame, merged, type Data } from "./merge.ts";
import type { Riders } from "./riders.ts";

const VERSION = 1;
const MARK = "watt-fee.json";
const ID = /^[\w-]{1,80}$/; // these become names of files
const RIDE_FILE = /^\d{4}-\d\d-\d\d-\d{4}-([\w-]{1,80})\.json$/;

const README = `This folder has the riders, routes, training programs and rides of an indoor cycling game.
The desktop app and the browser both use it, so that they show the same.

- riders/…/data.json   name, weights, settings and training programs
- riders/…/routes      the routes that were added
- riders/…/rides       a FIT file for each ride, for Garmin, Strava and other apps
- safety-copies        how everything was before it was combined for the first time. A copy can be loaded under Profiles

Please do not change or rename the files. They are not locked: they show weights, heart rates and where routes are.
`;

/** Something about the folder that the rider can understand and perhaps solve. */
export class FolderProblem extends Error {}

const encode = (text: string) => new TextEncoder().encode(text);
const parse = (content: Uint8Array | undefined): unknown => {
  try {
    return content && JSON.parse(new TextDecoder().decode(content));
  } catch {
    return undefined; // damaged, or not complete yet
  }
};

/**
 * Keeps the riders here the same as those in a folder. What is here stays complete, so riding works without the folder.
 * Everything can be done again at any time, and from more places: nothing is lost if two of them do it at once, because
 * each adds what is missing again the next time.
 */
export class FolderSync {
  private riders: Riders;
  private folder: DataFolder;
  private log: (line: string) => void;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(riders: Riders, folder: DataFolder, log: (line: string) => void) {
    this.riders = riders;
    this.folder = folder;
    this.log = log;
  }

  /** Before somebody is riding: all riders, with their routes. `copyName` is for a copy of what is here, the first time. */
  start(copyName?: string): Promise<void> {
    return this.inTurn(async () => {
      const mark = parse(await this.folder.read(MARK));
      if (isObject(mark) && typeof mark.version === "number" && mark.version > VERSION) throw new FolderProblem("The folder was made by a newer version of the game. Update the game to use it.");
      if (!mark) {
        await this.folder.write(MARK, encode(JSON.stringify({ format: "watt-fee-folder", version: VERSION })));
        await this.folder.write("README.txt", encode(README));
      }
      const here = this.riders.list();
      for (const { slot, id } of here) if (!id || !ID.test(id)) this.riders.store(slot).saveRiderId(crypto.randomUUID());
      if (copyName) {
        for (const { slot } of here) {
          const store = this.riders.store(slot);
          await this.folder.write(`safety-copies/${copyName}/${store.loadRiderId()}.json`, encode(writeBackup({ data: store.loadAll(), routes: await this.riders.routes(slot).list(), rides: [] })));
        }
      }
      for (const { slot } of here) await this.syncData(slot);
      const known = new Set(this.riders.list().map(({ id }) => id));
      for (const id of await this.folder.list("riders")) {
        if (!ID.test(id) || known.has(id)) continue;
        const data = parse(await this.folder.read(`riders/${id}/data.json`));
        if (!isObject(data) || !isProfile(data.profile) || isRemoved(data, "rider")) continue;
        const slot = this.riders.newSlot();
        this.riders.store(slot).replaceAll({ ...data, riderId: id });
        await this.syncData(slot);
      }
      for (const { slot } of this.riders.list()) await this.leaveIfRemoved(slot);
    });
  }

  /** The settings, programs and routes of one rider. True if something here changed. */
  data(slot: string): Promise<boolean> {
    return this.inTurn(() => this.syncData(slot));
  }

  /** The rides of one rider. */
  rides(slot: string): Promise<void> {
    return this.inTurn(() => this.syncRides(slot));
  }

  /** Writes one ride, also while it is going on. */
  ride(slot: string, ride: SavedRide): Promise<void> {
    return this.inTurn(() => this.writeRide(this.pathOf(slot), ride));
  }

  /** Deletes a rider here, and in all other places when they look in the folder. Their files stay in the folder. */
  removeRider(slot: string): Promise<void> {
    return this.inTurn(async () => {
      await this.syncData(slot);
      this.riders.store(slot).markRemoved("rider", true);
      await this.syncData(slot);
      await this.leaveIfRemoved(slot);
    });
  }

  /** Makes one rider of two, here and in all other places. */
  combine(into: string, from: string): Promise<void> {
    return this.inTurn(async () => {
      await this.syncData(from);
      await this.syncData(into);
      this.riders.store(from).markRemoved("rider", this.riders.store(into).loadRiderId()!);
      await this.syncData(from);
      await this.leaveIfRemoved(from);
      await this.syncData(into);
      await this.syncRides(into);
    });
  }

  /** One thing at a time, also with the game open in more tabs. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const locks = globalThis.navigator?.locks;
    const next = this.queue.then(() => (locks ? locks.request("watt-fee.folder", work) as Promise<T> : work()));
    this.queue = next.catch(() => {});
    return next;
  }

  private pathOf(slot: string): string {
    const id = this.riders.store(slot).loadRiderId();
    if (!id || !ID.test(id)) throw new Error("This rider has no place in the folder yet");
    return `riders/${id}`;
  }

  private async syncData(slot: string): Promise<boolean> {
    const store = this.riders.store(slot);
    const path = this.pathOf(slot);
    const file = await this.folder.read(`${path}/data.json`);
    const found = parse(file);
    if (file?.length && !isObject(found)) await this.folder.write(`${path}/data-damaged.json`, file);
    const there: Data = isObject(found) ? found : {};
    // Nothing may be saved here between reading and replacing, so there is no waiting in between.
    const here = store.loadAll();
    const both: Data = { ...merged(here, there), riderId: here.riderId };
    let hasChanged = !isSame(here, both);
    if (hasChanged) store.replaceAll(both);
    if (!isSame(there, both)) await this.folder.write(`${path}/data.json`, encode(JSON.stringify(both)));

    const table = this.riders.routes(slot);
    const routes = new Map((await table.list()).map((route) => [route.id, route]));
    const files = new Set((await this.folder.list(`${path}/routes`)).flatMap((name) => /^([\w-]{1,80})\.json$/.exec(name)?.[1] ?? []));
    for (const id of files) {
      const name = `${path}/routes/${id}.json`;
      if (isRemoved(both, id)) await this.folder.remove(name);
      else if (!routes.has(id)) {
        const route = parse(await this.folder.read(name));
        if (!isOwnRoute(route) || route.id !== id) {
          this.log(`A route in the folder cannot be used: ${id}`);
          continue;
        }
        await table.save({ ...route, name: cleanRouteName(route.name) });
        hasChanged = true;
      }
    }
    for (const [id, route] of routes) {
      if (isRemoved(both, id)) {
        await table.remove(id);
        hasChanged = true;
      } else if (!files.has(id) && ID.test(id)) await this.folder.write(`${path}/routes/${id}.json`, encode(JSON.stringify(route)));
    }
    return hasChanged;
  }

  private async syncRides(slot: string): Promise<void> {
    const path = this.pathOf(slot);
    const data = this.riders.store(slot).loadAll();
    const table = this.riders.rides(slot);
    const here = new Map((await table.list()).map((ride) => [ride.id, ride]));
    const seen = new Set<string>();
    for (const name of await this.folder.list(`${path}/rides`)) {
      const id = RIDE_FILE.exec(name)?.[1];
      if (!id) continue;
      const base = `${path}/rides/${name.slice(0, -".json".length)}`;
      if (isRemoved(data, id)) {
        await this.folder.remove(`${base}.fit`);
        await this.folder.remove(`${base}.json`);
        continue;
      }
      const facts = parse(await this.folder.read(`${base}.json`));
      const mine = here.get(id);
      if (!isObject(facts) || !isSavedRide({ ...facts, fit: new Uint8Array() }) || facts.id !== id) continue; // written again below, if it is here
      const ends = (facts as unknown as SavedRide).summary.endS;
      if (mine && mine.summary.endS >= ends) {
        if (mine.summary.endS === ends) seen.add(id);
        continue;
      }
      const fit = await this.folder.read(`${base}.fit`);
      if (!fit || fit.length !== facts.fitBytes) {
        this.log(`A ride in the folder is not complete: ${name}`);
        seen.add(id);
        continue;
      }
      const { fitBytes: _, ...ride } = facts;
      await table.save({ ...(ride as unknown as SavedRide), fit });
      seen.add(id);
    }
    for (const [id, ride] of here) {
      if (isRemoved(data, id)) await table.remove(id);
      else if (!seen.has(id)) await this.writeRide(path, ride);
    }
  }

  private async writeRide(path: string, ride: SavedRide): Promise<void> {
    if (!ID.test(ride.id)) return;
    const start = new Date(ride.summary.startS * 1000).toISOString(); // not in local time, or a trip would give a second file
    const base = `${path}/rides/${start.slice(0, 10)}-${start.slice(11, 16).replace(":", "")}-${ride.id}`;
    const { fit, ...facts } = ride;
    await this.folder.write(`${base}.fit`, fit);
    await this.folder.write(`${base}.json`, encode(JSON.stringify({ ...facts, fitBytes: fit.length })));
  }

  /** If a rider was removed or combined in another place, they go here too. First, all they have is put in the folder. */
  private async leaveIfRemoved(slot: string): Promise<void> {
    const data = this.riders.store(slot).loadAll();
    if (!isRemoved(data, "rider")) return;
    await this.syncRides(slot);
    const into = (data.removed as Data).rider;
    const target = this.riders.list().find((rider) => rider.id === into && rider.slot !== slot);
    if (target) await this.riders.combine(target.slot, slot);
    await this.riders.remove(slot);
  }
}
