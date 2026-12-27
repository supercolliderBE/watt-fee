// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "vite";

export default defineConfig({
  // Relative addresses, because GitHub Pages serves the game from a folder: /watt-fee/
  base: "./",
  build: { target: "esnext", rollupOptions: { input: ["index.html", "ride.html", "trainer.html"] } },
});
