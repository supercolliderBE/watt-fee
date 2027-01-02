// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, expect, test, vi } from "vitest";
import { LandAhead } from "../src/app/land.ts";
import type { Route } from "../src/core/route/route.ts";
import { FIRST_ROUTE } from "./first-route.ts";

afterEach(() => vi.unstubAllGlobals());

const real = (id: string): Route => ({ ...FIRST_ROUTE, id, location: { latitude: 46.5, longitude: 10.5, middleLatitude: 46.5 } });

/** A slow internet that never answers, and tells what was asked and what was given up. */
function slowInternet() {
  const asked: AbortSignal[] = [];
  vi.stubGlobal("caches", { open: async () => ({ match: async () => undefined, put: async () => {} }) });
  vi.stubGlobal("fetch", (_: string, { signal }: { signal: AbortSignal }) => new Promise((_, reject) => {
    asked.push(signal);
    signal.addEventListener("abort", () => reject(signal.reason as Error));
  }));
  return asked;
}

test("choosing another route stops asking for the land of the one before", async () => {
  const asked = slowInternet();
  const ahead = new LandAhead(async (id) => real(id), () => false, () => {});
  const first = (await ahead.load("a"))!;
  await vi.waitFor(() => expect(asked.length).toBeGreaterThan(10));
  expect(await ahead.load("a")).toBe(first); // goes on with the same
  const before = asked.length;
  const second = await ahead.load("b");
  expect(second).not.toBe(first);
  expect(asked.slice(0, before).every(({ aborted }) => aborted)).toBe(true);
  expect(await first.ground()).toBeUndefined();
  await vi.waitFor(() => expect(asked.length).toBeGreaterThan(before));
  expect(asked.slice(before).some(({ aborted }) => aborted)).toBe(false);
  ahead.stop();
});

test("land that failed is tried again, and a route that is not there gives nothing", async () => {
  vi.stubGlobal("caches", { open: async () => { throw new Error("not allowed"); } });
  vi.stubGlobal("fetch", async () => { throw new Error("no internet"); });
  const lines: string[] = [];
  const ahead = new LandAhead(async (id) => { if (id === "gone") throw new Error("no file"); return real(id); }, () => false, (line) => lines.push(line));
  const first = (await ahead.load("a"))!;
  expect(await first.ground()).toBeUndefined();
  expect(first).toMatchObject({ hasFailed: true, part: 1 });
  expect(await ahead.load("a")).not.toBe(first);
  expect(await ahead.load("gone")).toBeUndefined();
  expect(lines.join()).toContain("The route could not be loaded");
});
