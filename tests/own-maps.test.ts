// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, expect, test, vi } from "vitest";
import { CoverTiles } from "../src/adapters/terrain/cover-tiles.ts";
import { fileOfMap, loadSaved, useMapsFrom } from "../src/adapters/terrain/map-pictures.ts";
import { readPng, shrinkMap, writePng } from "../tools/shrink-map.ts";

afterEach(() => vi.unstubAllGlobals());

test("every map has a file name of its own, that any computer allows", async () => {
  const urls: string[] = [];
  // Close to where four sheets of the map meet, so some pictures come from more than one.
  await CoverTiles.around({ latitude: 45, longitude: 6, middleLatitude: 45 }, [{ east: 0, north: 0 }], undefined, async (url) => (urls.push(url), undefined));
  const files = urls.map(fileOfMap);
  expect(new Set(files).size).toBe(urls.length);
  for (const file of files) expect(file).toMatch(/^[\w./@-]+-[NS]\d\d[EW]\d{3}$/);
  expect(fileOfMap("https://tiles.openfreemap.org/planet/14/1/2.pbf")).toBe("tiles.openfreemap.org/planet/14/1/2.pbf");
});

test("maps that come with the app are used first, and the service only for the others", async () => {
  const asked: string[] = [];
  vi.stubGlobal("caches", { open: async () => ({ match: async () => undefined, put: async () => {} }) });
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url === "maps/a.org/here") return new Response("own");
    if (url === "maps/a.org/sea") return new Response("");
    return url.startsWith("maps/") ? new Response("", { status: 404 }) : new Response("service");
  });
  useMapsFrom("maps/");
  expect(await (await loadSaved("https://a.org/here"))!.text()).toBe("own");
  expect(await loadSaved("https://a.org/sea")).toBeUndefined();
  expect(asked).toEqual(["maps/a.org/here", "maps/a.org/sea"]);
  expect(await (await loadSaved("https://a.org/elsewhere"))!.text()).toBe("service");
});

test("a smaller file of heights has the same heights, in steps of 25 cm", () => {
  const rows = Buffer.alloc(256 * (256 * 3 + 1)); // the simplest PNG: no guesses
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) rows.set([128 + (y >> 6), x, (x * 7 + y) & 255], y * 769 + 1 + x * 3);
  const file = writePng(2, rows);
  const [before, after] = [readPng(file), readPng(shrinkMap("https://a.org/terrarium/12/1/1.png", file))];
  expect(after.pixels).toEqual(before.pixels.map((value, i) => (i % 3 === 2 ? value & 0xc0 : value)));
});

test("a smaller piece of the street map keeps only what the game reads", () => {
  const layer = (name: string) => Buffer.from([26, name.length + 2, 10, name.length, ...Buffer.from(name)]);
  const file = Buffer.concat([layer("landcover"), layer("building"), layer("housenumber"), layer("waterway")]);
  expect(shrinkMap("https://a.org/planet/14/1/1.pbf", file)).toEqual(Buffer.concat([layer("landcover"), layer("building"), layer("waterway")]));
});
