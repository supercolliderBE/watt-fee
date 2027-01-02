// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RouteLocation } from "../../core/route/location.ts";
import { CoverTiles, ownCover } from "./cover-tiles.ts";
import { loadSaved, SAVED_IN } from "./map-pictures.ts";
import { streetFiles, streetMapAround } from "./street-map.ts";
import { TerrainTiles } from "./terrain-tiles.ts";

// Routes whose maps the rider saved in advance. A list of the files of each is kept between the maps themselves, so that a
// browser that throws the maps away also throws away the list. Its address does not exist, and is never asked for.
const LISTS = "https://saved.invalid/";
const TRIES = 3;

type Files = [url: string, bytes: number][];

const open = () => caches.open(SAVED_IN);
const listOf = (id: string) => LISTS + encodeURIComponent(id);

async function filesOf(id: string): Promise<Files | undefined> {
  return (await (await open()).match(listOf(id)))?.json() as Promise<Files> | undefined;
}

/** Downloads all maps around a road, and fails if any of them cannot be kept. `isBuiltIn`: the route comes with the game. What was downloaded before is not asked again. */
export async function saveMaps(
  id: string, location: RouteLocation, road: readonly { east: number; north: number }[], onProgress: (part: number) => void, signal: AbortSignal, isBuiltIn: boolean, waitMs = 1500,
): Promise<void> {
  const files: Files = [];
  let hasFailed = false;
  const keep = async (url: string, get: () => Promise<Response | undefined>) => {
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted();
      if (hasFailed) throw new Error("Another map could not be saved"); // stops the rest
      try {
        files.push([url, (await (await get())?.blob())?.size ?? 0]);
        return;
      } catch (error) {
        const isFull = error instanceof Error && error.name === "QuotaExceededError";
        if (isFull || attempt === TRIES) {
          hasFailed = true;
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
      }
    }
  };
  const parts = [0, 0, 0];
  const show = (which: number) => (part: number) => {
    parts[which] = part;
    // Some maps still arrive after it has stopped.
    if (!signal.aborted && !hasFailed) onProgress(parts.reduce((a, b) => a + b) / parts.length);
  };
  const street = streetFiles(true);
  const stopped = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }));
  // The game itself says what it would load.
  const all = Promise.all([
    TerrainTiles.around(location, road, show(0), async (url) => (await keep(url, () => loadSaved(url, undefined, true)), new Float32Array())),
    CoverTiles.around(location, road, show(1), async (url) => (await keep(url, () => loadSaved(url, isBuiltIn ? async () => ownCover(url) : undefined, true)), undefined)),
    streetMapAround(location, road, show(2), async (zoom, x, y) => {
      const { url, load } = street(zoom, x, y);
      await keep(url, load);
      return undefined;
    }),
  ]);
  await Promise.race([all, stopped]); // does not wait for a slow service
  await (await open()).put(listOf(id), new Response(JSON.stringify(files)));
}

/** How much room the maps of these routes take together, or undefined if they are not all saved. */
export async function savedBytes(ids: readonly string[]): Promise<number | undefined> {
  const all = new Map<string, number>(); // routes can share maps
  for (const id of ids) {
    const files = await filesOf(id);
    if (!files) return undefined;
    for (const [url, bytes] of files) all.set(url, bytes);
  }
  return [...all.values()].reduce((a, b) => a + b, 0);
}

/** Deletes the maps of these routes, except those that another saved route needs too. */
export async function removeMaps(ids: readonly string[]): Promise<void> {
  const cache = await open();
  const removed = new Set<string>();
  for (const id of ids) {
    for (const [url] of (await filesOf(id)) ?? []) removed.add(url);
    await cache.delete(listOf(id));
  }
  const needed = await neededMaps();
  for (const url of removed) if (!needed.has(url)) await cache.delete(url);
}

/**
 * For when a rider deletes routes of their own: maps show where these are. Deletes everything that was not saved in advance
 * for another route, also the maps that were only kept because someone rode there. Without `ids`, everything goes.
 */
export async function forgetMaps(ids?: readonly string[]): Promise<void> {
  if (!ids) return void (await caches.delete(SAVED_IN));
  await removeMaps(ids);
  const cache = await open();
  const needed = await neededMaps();
  for (const { url } of await cache.keys()) if (!url.startsWith(LISTS) && !needed.has(url)) await cache.delete(url);
}

async function neededMaps(): Promise<Set<string>> {
  const cache = await open();
  const needed = new Set<string>();
  for (const request of await cache.keys()) {
    if (!request.url.startsWith(LISTS)) continue;
    for (const [url] of (await (await cache.match(request))!.json()) as Files) needed.add(url);
  }
  return needed;
}
