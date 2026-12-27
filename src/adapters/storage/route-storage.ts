// SPDX-License-Identifier: AGPL-3.0-or-later
import { isRoute, type Route, type RouteStore } from "../../core/route/route.ts";

const TABLE = "routes";

/** Keeps the rider's own routes in this browser. They are too large for the settings. */
export class RouteStorage implements RouteStore {
  private database: Promise<IDBDatabase> | undefined;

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

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open("watt-fee", 1);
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
