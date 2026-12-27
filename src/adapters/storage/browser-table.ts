// SPDX-License-Identifier: AGPL-3.0-or-later

/** Keeps things in this browser that are too large for the settings, such as routes and rides. */
export class BrowserTable<T extends { id: string }> {
  private database: Promise<IDBDatabase> | undefined;
  private name: string;
  private table: string;
  private isGood: (value: unknown) => value is T;

  private onChange: (id: string, isRemoved: boolean) => void;

  /** `onChange` hears what is deleted, and what is saved. */
  constructor(name: string, table: string, isGood: (value: unknown) => value is T, onChange: (id: string, isRemoved: boolean) => void = () => {}) {
    this.onChange = onChange;
    this.name = name;
    this.table = table;
    this.isGood = isGood;
  }

  async list(): Promise<T[]> {
    const saved: unknown[] = await this.run("readonly", (table) => table.getAll());
    return saved.filter(this.isGood); // a newer version of the app may have saved something else
  }

  async save(item: T): Promise<void> {
    await this.run("readwrite", (table) => table.put(item));
    this.onChange(item.id, false);
  }

  async remove(id: string): Promise<void> {
    await this.run("readwrite", (table) => table.delete(id));
    this.onChange(id, true);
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
      request.onupgradeneeded = () => request.result.createObjectStore(this.table, { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.database;
  }

  private async run<R>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(this.table, mode);
      const request = ask(transaction.objectStore(this.table));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  }
}
