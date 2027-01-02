// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { SERVICES } from "./src/adapters/terrain/services.ts";

/** Puts sw.js in the game, with the names of all its files. It lets a browser open the game without internet. */
const worksOffline: Plugin = {
  name: "works-offline",
  apply: "build",
  writeBundle({ dir }, bundle) {
    const all = Object.values(bundle);
    const isRoute = (file: (typeof all)[number]) => file.type === "chunk" && file.isDynamicEntry && /\/routes\//.test(file.facadeModuleId ?? "");
    // Photographs and scans for the most beautiful graphics: large, and a ride only needs some of them.
    const isPhoto = (file: (typeof all)[number]) => file.type === "asset" && file.originalFileNames.some((name) => /src\/render\/(close-up|houses|rider)\//.test(name));
    const isPage = ({ fileName }: (typeof all)[number]) => fileName.endsWith(".html");
    const names = (files: typeof all) => files.map(({ fileName }) => fileName).sort();
    const list = { pages: names(all.filter(isPage)), files: names(all.filter((file) => !isPage(file) && !isRoute(file) && !isPhoto(file))), routes: names(all.filter(isRoute)), photos: names(all.filter(isPhoto)) };
    const code = readFileSync(join(import.meta.dirname, "src/app/offline-worker.js"), "utf8");
    writeFileSync(join(dir!, "sw.js"), code.replace("GAME_FILES", JSON.stringify(list)));
  },
};

/** What the browser lets a page of the game do. Should somebody else's code ever get into it, then it cannot run, and cannot send anything anywhere else. */
const ALLOWED = [
  "default-src 'self'", "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // sizes and places in the page are written in the page
  "img-src 'self' data: blob:", `connect-src 'self' ${Object.values(SERVICES).join(" ")}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join("; ");
const refusesOthers: Plugin = {
  name: "refuses-others",
  apply: "build", // while building the game, vite puts its own code in the page
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: ALLOWED }, injectTo: "head-prepend" }],
};

export default defineConfig({
  // Relative addresses, because GitHub Pages serves the game from a folder: /watt-fee/
  base: "./",
  plugins: [worksOffline, refusesOthers],
  build: { target: "esnext", rollupOptions: { input: ["index.html", "ride.html", "trainer.html"] } },
});
