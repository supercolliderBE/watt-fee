// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the desktop app for this computer, in the folder app/: npm run app
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packager } from "@electron/packager";
import { build } from "vite";
import { DISPLAY_NAME } from "../src/core/name.ts";

const root = join(import.meta.dirname, "..");
const parts = join(root, "node_modules/.watt-fee-app"); // only what goes in the app: the game and its window, no libraries
rmSync(parts, { recursive: true, force: true });
mkdirSync(join(parts, "desktop"), { recursive: true });

await build({ root, logLevel: "warn" });
cpSync(join(root, "dist"), join(parts, "dist"), { recursive: true });
const maps = join(root, "maps");
if (existsSync(maps)) cpSync(maps, join(parts, "dist/maps"), { recursive: true });
else console.log("Without maps: the app will load them from the internet. First run: node tools/get-maps.ts");
await build({
  root, configFile: false, logLevel: "warn",
  build: { ssr: "desktop/main.ts", target: "esnext", outDir: join(parts, "desktop"), rollupOptions: { external: ["electron"], output: { entryFileNames: "main.js" } } },
});
cpSync(join(root, "desktop/preload.cjs"), join(parts, "desktop/preload.cjs"));
cpSync(join(root, "LICENSE"), join(parts, "LICENSE"));
writeFileSync(join(parts, "package.json"), JSON.stringify({ name: "watt-fee", productName: DISPLAY_NAME.replace("?", ""), version: "0.1.4", type: "module", main: "desktop/main.js" }));

const [folder] = await packager({
  dir: parts, out: join(root, "app"), overwrite: true, asar: true, quiet: true,
  // Without the question mark, which Windows does not allow in the name of a file.
  name: DISPLAY_NAME.replace("?", ""), appBundleId: "io.github.supercolliderbe.watt-fee", appCategoryType: "public.app-category.sports",
  ...(process.platform === "darwin" && { icon: join(root, "desktop/icon.icns") }),
  extendInfo: { NSDocumentsFolderUsageDescription: "To keep your riders and rides in the folder watt-fee, which your browser can use too.", NSBluetoothAlwaysUsageDescription: "To connect to your trainer and sensors.", CFBundleDisplayName: DISPLAY_NAME },
});
// Macs with an Apple chip only start signed apps. This is a signature without a name, so other Macs will warn about it.
if (process.platform === "darwin") execFileSync("codesign", ["--force", "--deep", "--sign", "-", join(folder!, `${DISPLAY_NAME.replace("?", "")}.app`)], { stdio: "inherit" });
console.log(`The app is in ${folder}`);
