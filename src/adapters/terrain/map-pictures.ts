// SPDX-License-Identifier: AGPL-3.0-or-later
import { toDegrees, type RouteLocation } from "../../core/route/location.ts";

// Maps of the whole earth, cut into small square pictures. All services number them in the same way.

export const SAVED_IN = "watt-fee-terrain";
export const PIXELS = 256; // each way in a picture
const AT_ONCE = 8;
const LONGEST_WAIT_MS = 20_000;
export const NOT_THERE = [404, 424]; // what services answer for places that they have no map of, such as open sea

export interface Level { zoom: number; aroundM: number }

/** Far north a tile covers much less ground, so that a map that is just as fine there has fewer levels. */
export const levelsAt = (levels: readonly Level[], latitude: number): Level[] => levels.map(({ zoom, aroundM }) => ({ zoom: latitude > 70 ? zoom - 2 : zoom, aroundM }));

export const wrapped = (x: number, zoom: number) => ((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom;
export const keyOf = (zoom: number, x: number, y: number) => (zoom * 2 ** 16 + x) * 2 ** 16 + y;

/** Where a place is on the map of the world, counted in tiles from the north-west. */
export function onMap(zoom: number, latitude: number, longitude: number): { x: number; y: number } {
  const angle = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  return { x: ((longitude + 180) / 360) * 2 ** zoom, y: ((1 - Math.asinh(Math.tan(angle)) / Math.PI) / 2) * 2 ** zoom };
}

export function tilesAround({ zoom, aroundM }: Level, location: RouteLocation, road: readonly { east: number; north: number }[]) {
  const found = new Map<number, { zoom: number; x: number; y: number }>();
  let last: { east: number; north: number } | undefined;
  for (const { east, north } of road) {
    if (last && Math.hypot(last.east - east, last.north - north) < aroundM / 10) continue;
    last = { east, north };
    const reach = aroundM * 1.1; // also covers the road up to the next place that is looked at
    const [low, high] = [-reach, reach].map((metres) => {
      const { latitude, longitude } = toDegrees(location, east + metres, north - metres);
      return onMap(zoom, latitude, longitude);
    }) as [{ x: number; y: number }, { x: number; y: number }];
    for (let x = Math.floor(low.x); x <= high.x; x++) {
      for (let y = Math.max(0, Math.floor(low.y)); y <= Math.min(2 ** zoom - 1, high.y); y++) {
        found.set(keyOf(zoom, wrapped(x, zoom), y), { zoom, x: wrapped(x, zoom), y });
      }
    }
  }
  return [...found.values()];
}

/** Does the same with everything, a few at a time. `onProgress` gets the part that is ready, from 0 to 1. */
export async function inParallel<T>(all: readonly T[], work: (one: T) => Promise<void>, onProgress: (part: number) => void): Promise<void> {
  const waiting = [...all];
  let done = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      await work(next);
      onProgress(++done / all.length);
    }
  }));
}

/**
 * Loads the pixels of one picture: red, green, blue and alpha, row by row from the north-west. It is then kept in this
 * browser, so that the same route also works without internet. Undefined if the service has no map of this place.
 */
export async function loadPicture(url: string, signal?: AbortSignal, addressOf?: () => Promise<string>): Promise<Uint8ClampedArray | undefined> {
  const answer = await loadSaved(url, addressOf, false, signal);
  if (!answer) return undefined;
  const picture = await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const pen = new OffscreenCanvas(PIXELS, PIXELS).getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(picture, 0, 0);
  picture.close();
  return pen.getImageData(0, 0, PIXELS, PIXELS).data;
}

/** The name of a file of a map, in the folder with maps that comes with the desktop app. tools/get-maps.ts fills it. */
export const fileOfMap = (url: string): string => url.replace("https://", "").replace(/\?.*item=\w*_(\w+)&.*/, "-$1");

let ownMaps: string | undefined;

/** Looks for maps in this folder first. An empty file there means that the service has no map of that place. */
export function useMapsFrom(folder: string): void {
  ownMaps = folder;
}

/**
 * Gets a file from the maps that come with the game, from this browser, or else from its service, and then keeps it under the name `url`.
 * With `mustKeep`, it fails if it cannot be kept. After `signal`, nothing is asked or kept any more.
 */
export async function loadSaved(url: string, addressOf: () => Promise<string> = async () => url, mustKeep = false, signal?: AbortSignal): Promise<Response | undefined> {
  signal?.throwIfAborted();
  const own = ownMaps === undefined ? undefined : await fetch(ownMaps + fileOfMap(url)).catch(() => undefined);
  if (own?.ok) {
    const file = await own.blob();
    return file.size > 0 ? new Response(file) : undefined;
  }
  const saved = await caches.open(SAVED_IN).catch((error: unknown) => {
    if (mustKeep) throw error;
    return undefined; // some browsers do not allow saving
  });
  let answer = await saved?.match(url);
  if (!answer) {
    // No cookies and no address of this page are sent along. The browser itself keeps no copy, because that would stay after the rider deletes the route.
    answer = await fetch(await addressOf(), { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.any([AbortSignal.timeout(LONGEST_WAIT_MS), ...(signal ? [signal] : [])]) });
    // That there is no map is kept too, as an empty file. Otherwise a route along the sea would not work without internet.
    if (NOT_THERE.includes(answer.status)) answer = new Response("");
    if (!answer.ok) throw new Error(`The map service answered ${answer.status}`);
    signal?.throwIfAborted();
    await saved?.put(url, answer.clone()).catch((error: unknown) => {
      if (mustKeep) throw error;
    });
  }
  const file = await answer.blob();
  return file.size > 0 ? new Response(file) : undefined;
}
