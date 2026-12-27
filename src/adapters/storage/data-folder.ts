// SPDX-License-Identifier: AGPL-3.0-or-later

/** A folder on the rider's computer. Paths are like "riders/1234/data.json". */
export interface DataFolder {
  /** What is in a folder, or nothing if it does not exist. */
  list(path: string): Promise<string[]>;
  read(path: string): Promise<Uint8Array<ArrayBuffer> | undefined>;
  /** Makes the folders that it needs. A file is never half written. */
  write(path: string, content: Uint8Array<ArrayBuffer>): Promise<void>;
  remove(path: string): Promise<void>;
}

/** What the desktop app gives to the page (desktop/preload.cjs). */
export interface AppFolder extends DataFolder {
  /** Where it is, to show to the rider. */
  place: string;
  open(): Promise<void>;
}
export const appFolder = (): AppFolder | undefined => (globalThis as { wattFeeFolder?: AppFolder }).wattFeeFolder;

type Permission = "granted" | "denied" | "prompt";
/** Not every browser has these yet, so TypeScript does not know them. */
type Handle = FileSystemDirectoryHandle & Record<"queryPermission" | "requestPermission", (options: { mode: "readwrite" }) => Promise<Permission>> & AsyncIterable<[string, FileSystemHandle]>;
type Picker = (options: { id: string; mode: "readwrite"; startIn: "documents" }) => Promise<Handle>;
const picker = () => (globalThis as { showDirectoryPicker?: Picker }).showDirectoryPicker;

const NAME = "watt-fee";
const MARK = "watt-fee.json"; // in each folder that the game uses

const isMissing = (error: unknown) => error instanceof DOMException && (error.name === "NotFoundError" || error.name === "TypeMismatchError");

/** A folder that the rider chose in a browser. */
export class BrowserFolder implements DataFolder {
  private root: FileSystemDirectoryHandle;

  constructor(root: FileSystemDirectoryHandle) {
    this.root = root;
  }

  async list(path: string): Promise<string[]> {
    const folder = await this.folder(path.split("/"), false);
    const names: string[] = [];
    if (folder) for await (const [name] of folder as Handle) names.push(name);
    return names;
  }

  async read(path: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const parts = path.split("/");
    const name = parts.pop()!;
    try {
      const file = await (await this.folder(parts, false))?.getFileHandle(name);
      return file && new Uint8Array(await (await file.getFile()).arrayBuffer());
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw error;
    }
  }

  async write(path: string, content: Uint8Array<ArrayBuffer>): Promise<void> {
    const parts = path.split("/");
    const name = parts.pop()!;
    const file = await (await this.folder(parts, true))!.getFileHandle(name, { create: true });
    const writer = await file.createWritable(); // replaces the file when it is closed
    try {
      await writer.write(content);
    } catch (error) {
      await writer.abort().catch(() => {});
      throw error;
    }
    await writer.close();
  }

  async remove(path: string): Promise<void> {
    const parts = path.split("/");
    const name = parts.pop()!;
    await (await this.folder(parts, false))?.removeEntry(name).catch((error: unknown) => {
      if (!isMissing(error)) throw error;
    });
  }

  private async folder(parts: string[], create: boolean): Promise<FileSystemDirectoryHandle | undefined> {
    let folder = this.root;
    try {
      for (const part of parts) if (part) folder = await folder.getDirectoryHandle(part, { create });
    } catch (error) {
      if (!create && isMissing(error)) return undefined;
      throw error;
    }
    return folder;
  }
}

/** Remembers the folder that was chosen in this browser. */
export class ChosenFolder {
  /** Whether this browser can use a folder at all: Chrome and Edge on a computer. */
  static isPossible = (): boolean => picker() !== undefined;

  /** The folder, and whether the browser wants the rider to allow it again. */
  async find(): Promise<{ folder: DataFolder; needsPermission: boolean } | undefined> {
    const handle = await this.run<Handle | undefined>("readonly", (table) => table.get(NAME));
    return handle && { folder: new BrowserFolder(handle), needsPermission: (await handle.queryPermission({ mode: "readwrite" })) !== "granted" };
  }

  /** Only works right after a click. False if the rider said no. */
  async askPermission(): Promise<boolean> {
    const handle = await this.run<Handle | undefined>("readonly", (table) => table.get(NAME));
    return (await handle?.requestPermission({ mode: "readwrite" })) === "granted";
  }

  /** Lets the rider choose. False if they changed their mind. */
  async choose(): Promise<boolean> {
    let chosen: Handle;
    try {
      chosen = await picker()!({ id: NAME, mode: "readwrite", startIn: "documents" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      throw error;
    }
    const handle = await ownFolderIn(chosen);
    await this.run("readwrite", (table) => table.put(handle, NAME));
    return true;
  }

  async forget(): Promise<void> {
    await this.run("readwrite", (table) => table.delete(NAME));
  }

  private async run<R>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest): Promise<R> {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("watt-fee.folder", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("folder");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<R>((resolve, reject) => {
        const request = ask(database.transaction("folder", mode).objectStore("folder"));
        request.onsuccess = () => resolve(request.result as R);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  }
}

/** Riders may choose the folder itself, or the one that it is in. Files never end up between their other files. */
async function ownFolderIn(chosen: Handle): Promise<FileSystemDirectoryHandle> {
  const names: string[] = [];
  for await (const [name] of chosen) names.push(name);
  if (chosen.name === NAME || names.includes(MARK)) return chosen;
  return chosen.getDirectoryHandle(NAME, { create: true });
}
