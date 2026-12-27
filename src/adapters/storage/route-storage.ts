// SPDX-License-Identifier: AGPL-3.0-or-later
import { isRoute, type Route, type RouteStore } from "../../core/route/route.ts";

const TABLE = "routes";

/** Keeps the rider's own routes in this browser. They are too large for the settings. */
export class RouteStorage implements RouteStore {
  private database: Promise<IDBDatabase> | undefined;
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  async list(): Promise<Route[]> {
    const saved: unknown[] = await this.run("readonly", (table) => table.getAll());
    return saved.filter(isRoute); // a newer version of the app may have saved something else
  }

  async save(route: Route): Promise<void> {
    await this.run("readwrite", (table) => table.put(route));
  }

  async remove(id: string): Promise<void> {
    await this.run("readwrite", (table) => table.delete(id));
  }

  async removeAll(): Promise<void> {
    (await this.database)?.close();
    this.database = undefined;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(this.name);
      // If another tab still uses it, the browser deletes it when that tab is closed.
      request.onsuccess = request.onblocked = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.database;
  }

  private async run<T>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(TABLE, mode);
      const request = ask(transaction.objectStore(TABLE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  }
}
