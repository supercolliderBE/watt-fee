// SPDX-License-Identifier: AGPL-3.0-or-later
import { BrowserStorage } from "./browser-storage.ts";
import { RouteStorage } from "./route-storage.ts";

const DATA = "watt-fee.data";
const DATABASE = "watt-fee";
const CHOSEN = "watt-fee.rider";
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

  newSlot(): string {
    return this.list().length === 0 ? "" : crypto.randomUUID();
  }

  store(slot: string): BrowserStorage {
    return new BrowserStorage(this.storage, slot ? `${DATA}.${slot}` : DATA);
  }

  routes(slot: string): RouteStorage {
    return new RouteStorage(slot ? `${DATABASE}-${slot}` : DATABASE);
  }

  /** Deletes everything of one rider. */
  async remove(slot: string): Promise<void> {
    await this.routes(slot).removeAll();
    this.storage.removeItem(slot ? `${DATA}.${slot}` : DATA);
  }
}
