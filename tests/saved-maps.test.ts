// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadSaved } from "../src/adapters/terrain/map-pictures.ts";
import { forgetMaps, removeMaps, savedBytes, saveMaps } from "../src/adapters/terrain/saved-maps.ts";

const here = { latitude: 50.8, longitude: 3.6, middleLatitude: 50.8 };
const road = [{ east: 0, north: 0 }];
const near = [{ east: 3000, north: 0 }]; // shares some maps, but not all
const running = new AbortController().signal;

let kept: Map<string, Response>;
let asked: string[];
let service: (url: string) => Response;
let isFull = false;

beforeEach(() => {
  [kept, asked, isFull] = [new Map(), [], false];
  service = () => new Response("1234567890");
  const cache = {
    match: async (request: string | { url: string }) => kept.get(typeof request === "string" ? request : request.url)?.clone(),
    put: async (url: string, answer: Response) => {
      if (isFull) throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
      kept.set(url, answer);
    },
    delete: async (url: string) => kept.delete(url),
    keys: async () => [...kept.keys()].map((url) => ({ url })),
  };
  vi.stubGlobal("caches", { open: async () => cache, delete: async () => kept.clear() });
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return url.endsWith("/planet") ? Response.json({ tiles: [`${url}/week/{z}/{x}/{y}.pbf`] }) : service(url);
  });
});
afterEach(() => vi.unstubAllGlobals());

test("after saving a route, all its maps are there without internet", async () => {
  expect(await savedBytes(["a"])).toBeUndefined();
  const parts: number[] = [];
  await saveMaps("a", here, road, (part) => parts.push(part), running, false);
  expect(parts.at(-1)).toBe(1);
  const maps = kept.size - 1; // and one list
  expect(await savedBytes(["a"])).toBe(maps * 10);
  asked = [];
  await saveMaps("a", here, road, () => {}, running, false);
  expect(asked).toEqual([]);
});

test("a place without a map is remembered, so that the sea also works without internet", async () => {
  service = () => new Response("", { status: 404 });
  expect(await loadSaved("https://a.org/sea")).toBeUndefined();
  asked = [];
  expect(await loadSaved("https://a.org/sea")).toBeUndefined();
  expect(asked).toEqual([]);
});

test("a route only counts as saved if everything is", async () => {
  service = (url) => new Response("1", { status: url.includes("terrarium") ? 500 : 200 });
  await expect(saveMaps("a", here, road, () => {}, running, false, 0)).rejects.toThrow("500");
  expect(await savedBytes(["a"])).toBeUndefined();
  isFull = true;
  service = () => new Response("1");
  await expect(saveMaps("a", here, near, () => {}, running, false, 0)).rejects.toThrow("full");
});

test("a service that fails once is asked again", async () => {
  let failures = 0;
  service = () => (failures++ < 1 ? new Response("", { status: 503 }) : new Response("1"));
  await saveMaps("a", here, road, () => {}, running, false, 0);
  expect(await savedBytes(["a"])).toBeGreaterThan(0);
});

test("a rider can stop, and what is there stays", async () => {
  const stop = new AbortController();
  await expect(saveMaps("a", here, road, (part) => part > 0.3 && stop.abort(), stop.signal, false)).rejects.toThrow();
  expect(kept.size).toBeGreaterThan(0);
  expect(await savedBytes(["a"])).toBeUndefined();
});

test("stopping does not wait for a service that does not answer", async () => {
  const stop = new AbortController();
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const saving = saveMaps("a", here, road, () => {}, stop.signal, false);
  stop.abort();
  await expect(saving).rejects.toThrow();
});

test("maps that arrive after stopping do not count as progress", async () => {
  const stop = new AbortController();
  const arrive: (() => void)[] = [];
  vi.stubGlobal("fetch", () => new Promise((resolve) => arrive.push(() => resolve(new Response("1")))));
  let shown = 0;
  const saving = saveMaps("a", here, road, () => shown++, stop.signal, false);
  await vi.waitFor(() => expect(arrive.length).toBeGreaterThan(8));
  stop.abort();
  await expect(saving).rejects.toThrow();
  for (const answer of arrive) answer();
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(shown).toBe(0);
});

test("removing a route leaves the maps that another saved route needs", async () => {
  await saveMaps("a", here, road, () => {}, running, false);
  await saveMaps("b", here, near, () => {}, running, false);
  const [a, b, both] = [await savedBytes(["a"]), await savedBytes(["b"]), await savedBytes(["a", "b"])];
  expect(both).toBeLessThan(a! + b!);
  await removeMaps(["a"]);
  expect(await savedBytes(["a"])).toBeUndefined();
  expect(kept.size - 1).toBe(b! / 10);
  asked = [];
  await saveMaps("b", here, near, () => {}, running, false);
  expect(asked).toEqual([]);
});

test("deleting an own route leaves no map that shows where it was", async () => {
  await saveMaps("famous", here, near, () => {}, running, false);
  const before = kept.size;
  await loadSaved("https://a.org/ridden"); // kept because someone rode there
  await saveMaps("own", { ...here, longitude: 8 }, road, () => {}, running, false);
  await forgetMaps(["own"]);
  expect(kept.size).toBe(before);
  await forgetMaps();
  expect(kept.size).toBe(0);
});
