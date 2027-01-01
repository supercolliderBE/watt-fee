// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";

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

export default defineConfig({
  // Relative addresses, because GitHub Pages serves the game from a folder: /watt-fee/
  base: "./",
  plugins: [worksOffline],
  build: { target: "esnext", rollupOptions: { input: ["index.html", "ride.html", "trainer.html"] } },
});
