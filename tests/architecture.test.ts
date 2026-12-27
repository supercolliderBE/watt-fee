// SPDX-License-Identifier: AGPL-3.0-or-later
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, test } from "vitest";

/** What each folder may import, from the dependency rules in SPEC.md section 2. */
const ALLOWED: Record<string, string[]> = {
  core: ["core"],
  protocol: ["protocol"],
  world: ["core", "world"],
  adapters: ["core", "protocol", "adapters"],
  render: ["core", "world", "render"],
  ui: ["core", "ui"],
  app: ["core", "protocol", "world", "adapters", "render", "ui", "app", ".."], // ".." is outside src: the routes that come with the game
};
const WITHOUT_LIBRARIES = ["core", "protocol", "world"];

const src = join(import.meta.dirname, "../src");
const folderOf = (path: string) => relative(src, path).split(sep)[0]!;

/** Returns what is wrong with the imports in a file. */
function problems(file: string, code: string): string[] {
  const folder = folderOf(file);
  const imports = [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]!);
  return imports.filter((name) => (name.startsWith(".")
    ? !ALLOWED[folder]?.includes(folderOf(join(file, "..", name)))
    : WITHOUT_LIBRARIES.includes(folder)));
}

test("each part of the app imports only what it may", () => {
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".ts"));
  expect(files.length).toBeGreaterThan(10);
  for (const name of files) {
    const file = join(src, name);
    expect(problems(file, readFileSync(file, "utf8")), name).toEqual([]);
  }
});

test("the check above notices a wrong import", () => {
  const file = join(src, "core/physics/motion.ts");
  expect(problems(file, 'import { a } from "../trainer.ts";')).toEqual([]);
  expect(problems(file, 'import { a } from "../../ui/page.ts";\nimport "three";')).toEqual(["../../ui/page.ts", "three"]);
  expect(problems(join(src, "ui/page.ts"), 'import type { A } from "../adapters/a.ts";')).toEqual(["../adapters/a.ts"]);
});
