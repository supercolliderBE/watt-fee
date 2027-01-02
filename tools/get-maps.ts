// SPDX-License-Identifier: AGPL-3.0-or-later
// Downloads the maps of all routes that come with the game, for the desktop app: node tools/get-maps.ts
// They go in the folder maps/, which is not in git. What is there already is not asked again, so it can be stopped and started.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CoverTiles, ownCover } from "../src/adapters/terrain/cover-tiles.ts";
import { fileOfMap, NOT_THERE } from "../src/adapters/terrain/map-pictures.ts";
import { STREETS, streetMapAround } from "../src/adapters/terrain/street-map.ts";
import { TerrainTiles } from "../src/adapters/terrain/terrain-tiles.ts";
import { shrinkMap } from "./shrink-map.ts";
import { unpackRoute } from "../src/core/route/packed.ts";
import { Road } from "../src/core/route/route.ts";

const root = join(import.meta.dirname, "..");
const AT_ONCE = 5; // for each service: they are free and shared
const TRIES = 5;

// The game itself says what it would load.
const wanted = { hills: new Set<string>(), covers: new Set<string>(), streets: new Set<string>() };
for (const name of readdirSync(join(root, "routes"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".json"))) {
  const route = unpackRoute(JSON.parse(readFileSync(join(root, "routes", name), "utf8")));
  if (!route?.location) continue;
  const { drawn } = new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
  await TerrainTiles.around(route.location, drawn, undefined, async (url) => (wanted.hills.add(url), new Float32Array()));
  await CoverTiles.around(route.location, drawn, undefined, async (url) => (wanted.covers.add(url), undefined));
  await streetMapAround(route.location, drawn, undefined, async (zoom, x, y) => (wanted.streets.add(`${STREETS}/${zoom}/${x}/${y}.pbf`), undefined));
}

// The map of streets has a new address each week.
const { tiles } = (await (await fetch(STREETS)).json()) as { tiles: [string] };
const addressOf = (url: string) => {
  const place = url.startsWith(STREETS) && /(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(url);
  return place ? tiles[0].replace("{z}", place[1]!).replace("{x}", place[2]!).replace("{y}", place[3]!) : url;
};

async function get(url: string): Promise<number> {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(addressOf(url), { signal: AbortSignal.timeout(40_000) });
      if (!answer.ok && !NOT_THERE.includes(answer.status)) throw new Error(`${answer.status}`);
      const content = shrinkMap(url, answer.ok ? Buffer.from(await answer.arrayBuffer()) : Buffer.alloc(0));
      const file = join(root, "maps", fileOfMap(url));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.part`, content);
      renameSync(`${file}.part`, file); // so that a half file never counts
      return content.length;
    } catch (error) {
      if (attempt === TRIES) throw new Error(`${url}: ${error}`);
      await new Promise((resolve) => setTimeout(resolve, 3000 * 2 ** attempt));
    }
  }
}

let missing = 0;
await Promise.all(Object.entries(wanted).map(async ([kind, urls]) => {
  const waiting = [...urls].filter((url) => !existsSync(join(root, "maps", fileOfMap(url))));
  console.log(`${kind}: ${urls.size} files, ${waiting.length} still to get`);
  let [done, bytes, failedInARow] = [0, 0, 0];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let url = waiting.pop(); url && failedInARow < 10; url = waiting.pop()) {
      try {
        const size = await get(url);
        bytes += size;
        failedInARow = 0;
      } catch (error) {
        missing++;
        failedInARow++;
        console.log(String(error));
      }
      if (++done % 500 === 0) console.log(`${kind}: ${done} done, ${(bytes / 1e6).toFixed(0)} MB`);
    }
  }));
  missing += waiting.length;
  console.log(`${kind}: ready, ${(bytes / 1e6).toFixed(0)} MB`);
}));
// Woods and water also go online with the game, so these are in git.
for (const url of wanted.covers) {
  const [from, to] = [join(root, "maps", fileOfMap(url)), join(root, "public", ownCover(url))];
  if (!existsSync(from) || existsSync(to)) continue;
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}
console.log(missing > 0 ? `${missing} files are missing. Run this again later.` : "All maps are there.");
