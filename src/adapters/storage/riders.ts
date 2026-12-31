// SPDX-License-Identifier: AGPL-3.0-or-later
import { isSavedRide, type SavedRide } from "../../core/ride/ride-recorder.ts";
import { isRoute, type Route } from "../../core/route/route.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { isObject, merged } from "./merge.ts";
import { BrowserTable } from "./browser-table.ts";

const DATA = "watt-fee.data";
const DATABASE = "watt-fee";
const RIDES = "watt-fee.rides";
const CHOSEN = "watt-fee.rider";
const PROGRAM = "watt-fee.program";
const ASK = "?";

export interface Rider {
  /** Which place in this browser is theirs. The first rider has "". */
  slot: string;
  /** The same on every computer. Absent until their data is saved in a file. */
  id: string | undefined;
  name: string | undefined;
  riderKg: number;
}

type Saved = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Everybody who rides in this browser. Each has their own settings, training programs and routes. */
export class Riders {
  private storage: Saved;
  private session: Pick<Storage, "getItem" | "setItem">;

  /** `session` forgets who is riding when the page is closed, but not when it is loaded again. */
  constructor(storage: Saved, session: Pick<Storage, "getItem" | "setItem">) {
    this.storage = storage;
    this.session = session;
  }

  list(): Rider[] {
    const keys = Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i) ?? "");
    return keys.filter((key) => key === DATA || key.startsWith(`${DATA}.`)).sort().flatMap((key) => {
      const slot = key.slice(DATA.length + 1);
      const store = this.store(slot);
      const profile = store.load();
      return profile ? [{ slot, id: store.loadRiderId(), name: profile.name, riderKg: profile.riderKg }] : [];
    });
  }

  /** Who is riding, or undefined if the rider has to be asked. */
  chosen(): string | undefined {
    const riders = this.list();
    const slot = this.session.getItem(CHOSEN);
    if (slot === ASK) return undefined;
    return (riders.find((rider) => rider.slot === slot) ?? (riders.length === 1 ? riders[0] : undefined))?.slot;
  }

  choose(slot: string): void {
    this.session.setItem(CHOSEN, slot);
  }

  /** The next time that the page is loaded, it asks who is riding. */
  askAgain(): void {
    this.session.setItem(CHOSEN, ASK);
  }

  /** Keeps the training program while the game itself loads the page again, because the rider chose a route or changed their settings. */
  keepProgram(id: string | undefined): void {
    this.session.setItem(PROGRAM, id ?? "");
  }

  /** The program that was kept. Only once: whoever opens the game rides freely, until they start a program. */
  takeProgram(): string | undefined {
    const id = this.session.getItem(PROGRAM) || undefined;
    if (id) this.keepProgram(undefined);
    return id;
  }

  newSlot(): string {
    return this.list().length === 0 ? "" : crypto.randomUUID();
  }

  store(slot: string): BrowserStorage {
    return new BrowserStorage(this.storage, slot ? `${DATA}.${slot}` : DATA);
  }

  routes(slot: string): BrowserTable<Route> {
    return new BrowserTable(slot ? `${DATABASE}-${slot}` : DATABASE, "routes", isRoute, this.marker(slot));
  }

  rides(slot: string): BrowserTable<SavedRide> {
    return new BrowserTable(slot ? `${RIDES}.${slot}` : RIDES, "rides", isSavedRide, this.marker(slot));
  }

  private marker(slot: string) {
    return (id: string, isRemoved: boolean) => this.store(slot).markRemoved(id, isRemoved);
  }

  /** Makes one rider of two: everything of `from` goes to `into`, and for each setting the newest counts. */
  async combine(into: string, from: string): Promise<void> {
    const [target, source] = [this.store(into), this.store(from)];
    for (const route of await this.routes(from).list()) await this.routes(into).save(route);
    for (const ride of await this.rides(from).list()) await this.rides(into).save(ride);
    const riderId = target.loadRiderId();
    const data = source.loadAll();
    // That one of them stops is not true for the other.
    for (const [part, name] of [["removed", "rider"], ["changed", "removed.rider"]] as const) {
      if (isObject(data[part])) data[part] = Object.fromEntries(Object.entries(data[part]).filter(([key]) => key !== name));
    }
    target.replaceAll({ ...merged(data, target.loadAll()), riderId });
  }

  /** Deletes everything of one rider. */
  async remove(slot: string): Promise<void> {
    await this.routes(slot).removeAll();
    await this.rides(slot).removeAll();
    this.storage.removeItem(slot ? `${DATA}.${slot}` : DATA);
  }
}
