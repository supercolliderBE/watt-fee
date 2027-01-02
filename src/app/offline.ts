// SPDX-License-Identifier: AGPL-3.0-or-later
/// <reference types="vite/client" />
import { removeMaps, saveMaps, savedBytes } from "../adapters/terrain/saved-maps.ts";
import { Road, type Route } from "../core/route/route.ts";
import type { Offline } from "../ui/offline.ts";

const isApp = () => location.protocol === "watt-fee:"; // the desktop app has the game and the maps of its routes inside

/** Lets the browser keep the game itself, so that it opens without internet. Gives false if that is not possible. */
export async function keepGame(): Promise<boolean> {
  if (isApp()) return true;
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return false;
  try {
    const { installing, waiting, active } = await navigator.serviceWorker.register("sw.js");
    if (!active) await new Promise<void>((resolve, reject) => {
      const worker = installing ?? waiting;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant") reject(new Error("The game could not be kept"));
      });
    });
    // What the page loaded before that, such as the route, goes through the worker once more, so that it is kept too.
    const own = performance.getEntriesByType("resource").filter(({ name }) => name.startsWith(new URL("assets/", location.href).href));
    if (!active) await Promise.all(own.map(({ name }) => fetch(name)));
    return true;
  } catch {
    return false;
  }
}

/** Lets the worker get all photographs, for a ride without internet. Without them, a ride has simpler graphics. */
async function keepPhotos(): Promise<void> {
  const { active } = await navigator.serviceWorker.ready;
  const { port1, port2 } = new MessageChannel();
  const isDone = new Promise<boolean>((resolve) => (port1.onmessage = ({ data }) => resolve(data as boolean)));
  active!.postMessage("keep photos", [port2]);
  if (!(await isDone)) throw new Error("The photographs could not be kept");
}

/** Saves the maps of routes before they are ridden, one route at a time. */
export function offlineRoutes(load: (id: string) => Promise<Route | undefined>, isBuiltIn: (id: string) => boolean, isGameKept: Promise<boolean>): Offline {
  const listeners = new Set<() => void>();
  let stop: AbortController | undefined;
  const offline: Offline = {
    job: undefined,
    isIncluded: (ids) => isApp() && ids.every(isBuiltIn),
    bytesOf: savedBytes,
    async save(ids) {
      const { signal } = (stop = new AbortController());
      const show = (part: number) => {
        offline.job = { ids, part };
        for (const tell of listeners) tell();
      };
      show(0);
      try {
        await navigator.storage?.persist?.().catch(() => false); // asks the browser not to throw it away when the disk gets full
        const isKept = await isGameKept; // before the routes, which are kept in the same way
        if (isKept && !isApp()) await keepPhotos();
        for (const [i, id] of ids.entries()) {
          signal.throwIfAborted();
          const route = await load(id);
          if (!route) throw new Error("The route could not be loaded");
          const { points, isLoop } = route.segments[0]!;
          if (route.location && (await savedBytes([id])) === undefined) {
            await saveMaps(id, route.location, new Road(points, isLoop).drawn, (part) => show((i + part) / ids.length), signal, isBuiltIn(id));
          }
          show((i + 1) / ids.length);
        }
        return isKept ? "" : "The maps are saved, but this browser cannot keep the game itself. It still needs the internet to open.";
      } catch (error) {
        if (signal.aborted) return "Stopped. What was downloaded is kept, so it goes on from there next time.";
        throw error;
      } finally {
        offline.job = undefined;
        for (const tell of listeners) tell();
      }
    },
    stop: () => stop?.abort(),
    remove: removeMaps,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return offline;
}
