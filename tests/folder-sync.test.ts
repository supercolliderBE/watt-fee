// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, expect, test, vi } from "vitest";
import type { BrowserTable } from "../src/adapters/storage/browser-table.ts";
import type { DataFolder } from "../src/adapters/storage/data-folder.ts";
import { FolderSync } from "../src/adapters/storage/folder-sync.ts";
import { merged } from "../src/adapters/storage/merge.ts";
import { Riders } from "../src/adapters/storage/riders.ts";
import type { SavedRide } from "../src/core/ride/ride-recorder.ts";
import type { Route } from "../src/core/route/route.ts";
import type { Workout } from "../src/core/workout/workout.ts";
import { FIRST_ROUTE } from "./first-route.ts";

let clock = 1_800_000_000_000;
beforeEach(() => {
  vi.spyOn(Date, "now").mockImplementation(() => (clock += 1000));
});

function memoryFolder() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const folder: DataFolder = {
    list: async (path) => [...new Set([...files.keys()].filter((name) => name.startsWith(`${path}/`)).map((name) => name.slice(path.length + 1).split("/")[0]!))],
    read: async (path) => files.get(path),
    write: async (path, content) => void files.set(path, content.slice()),
    remove: async (path) => void files.delete(path),
  };
  return { files, folder };
}

/** Riders whose routes and rides are kept in memory, as this test has no browser. */
class TestRiders extends Riders {
  private tables = new Map<string, Map<string, unknown>>();
  private table<T extends { id: string }>(name: string, slot: string): BrowserTable<T> {
    const key = `${name}.${slot}`;
    if (!this.tables.has(key)) this.tables.set(key, new Map());
    const items = this.tables.get(key)! as Map<string, T>;
    return {
      list: async () => [...items.values()], removeAll: async () => items.clear(),
      save: async (item: T) => { items.set(item.id, item); this.store(slot).markRemoved(item.id, false); },
      remove: async (id: string) => { items.delete(id); this.store(slot).markRemoved(id, true); },
    } as unknown as BrowserTable<T>;
  }
  override routes = (slot: string) => this.table<Route>("routes", slot);
  override rides = (slot: string) => this.table<SavedRide>("rides", slot);
}

function place(folder: DataFolder) {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key), key: (i: number) => [...items.keys()][i] ?? null, get length() { return items.size; },
  };
  const riders = new TestRiders(storage, storage);
  const problems: string[] = [];
  const sync = new FolderSync(riders, folder, (line) => problems.push(line));
  /** Everything, as when the page is opened. */
  const open = async () => {
    await sync.start();
    for (const { slot } of riders.list()) await sync.rides(slot);
  };
  return { riders, sync, open, problems };
}

const route = (id: string): Route => ({ ...FIRST_ROUTE, id, name: `Route ${id}` });
const ride = (id: string, endS = 1_798_000_100): SavedRide => ({
  id, routeName: "Koppenberg", isPretend: false, fit: new Uint8Array(endS % 97 + 20).fill(7),
  summary: { startS: 1_798_000_000, endS, movingS: 100, distanceM: 900, climbM: 3, descentM: 1, average: {}, highest: {} },
});
const program = (id: string): Workout => ({ id, name: id, steps: [{ durationS: 60, from: { watts: 100 }, to: { watts: 100 } }] as unknown as Workout["steps"], cues: [] });
const sam = { name: "Sam", riderKg: 70, bikeKg: 8 };

async function twoPlaces() {
  const { files, folder } = memoryFolder();
  const [app, browser] = [place(folder), place(folder)];
  browser.riders.store("").save(sam);
  await browser.riders.routes("").save(route("r1"));
  await browser.riders.rides("").save(ride("a1"));
  await browser.open();
  await app.open();
  return { files, folder, app, browser, slot: app.riders.list()[0]!.slot };
}

test("a rider of the browser appears in the app, with routes and rides", async () => {
  const { app, browser, slot } = await twoPlaces();
  expect(app.riders.list()).toEqual(browser.riders.list().map((rider) => ({ ...rider, slot })));
  expect(await app.riders.routes(slot).list()).toEqual([route("r1")]);
  expect(await app.riders.rides(slot).list()).toEqual([ride("a1")]);
});

test("the newest of each setting counts, wherever it was changed", async () => {
  const { app, browser, slot } = await twoPlaces();
  app.riders.store(slot).save({ ...sam, riderKg: 72 });
  browser.riders.store("").saveHillFeel(0.8);
  browser.riders.store("").saveFtp(250);
  await browser.open();
  await app.open();
  await browser.open();
  for (const store of [app.riders.store(slot), browser.riders.store("")]) {
    expect([store.load()?.riderKg, store.loadHillFeel(), store.loadFtp()]).toEqual([72, 0.8, 250]);
  }
  app.riders.store(slot).save({ ...sam, riderKg: 72, ftpW: undefined }); // taken away
  await app.open();
  await browser.open();
  expect(browser.riders.store("").loadFtp()).toBeUndefined();
});

test("what is added in two places is put together, and what is deleted stays deleted", async () => {
  const { app, browser, slot, files } = await twoPlaces();
  const [a, b] = [app.riders, browser.riders];
  a.store(slot).saveWorkout(program("p1"));
  b.store("").saveWorkout(program("p2"));
  await a.routes(slot).save(route("r2"));
  await b.routes("").remove("r1");
  await a.rides(slot).remove("a1");
  await b.rides("").save(ride("b1"));
  for (const one of [app, browser, app, browser]) await one.open();
  for (const [riders, at] of [[a, slot], [b, ""]] as const) {
    expect(riders.store(at).loadWorkouts().map(({ id }) => id).sort()).toEqual(["p1", "p2"]);
    expect((await riders.routes(at).list()).map(({ id }) => id)).toEqual(["r2"]);
    expect((await riders.rides(at).list()).map(({ id }) => id)).toEqual(["b1"]);
  }
  expect([...files.keys()].filter((name) => /(\/r1|-a1)\.(json|fit)$/.test(name))).toEqual([]);
  a.store(slot).removeWorkout("p2");
  await app.open();
  await browser.open();
  expect(b.store("").loadWorkouts().map(({ id }) => id)).toEqual(["p1"]);
});

test("a ride that went on after it was shared is replaced by the longer one", async () => {
  const { app, browser, slot } = await twoPlaces();
  const longer = ride("a1", 1_798_000_900);
  await browser.sync.ride("", longer);
  await app.open();
  expect(await app.riders.rides(slot).list()).toEqual([longer]);
});

test("a ride that is not complete yet is not used, and nothing is written again without a change", async () => {
  const { app, browser, files, folder } = await twoPlaces();
  const [fit] = [...files.keys()].filter((name) => name.endsWith(".fit"));
  const whole = files.get(fit!)!;
  files.set(fit!, whole.slice(0, 5));
  const late = place(folder);
  await late.open();
  expect(await late.riders.rides("").list()).toEqual([]);
  expect(late.problems).toHaveLength(1);
  files.set(fit!, whole);
  await late.open();
  expect(await late.riders.rides("").list()).toHaveLength(1);
  const write = vi.spyOn(folder, "write");
  for (const one of [app, browser, late, app]) await one.open();
  expect(write).not.toHaveBeenCalled();
});

test("a rider who is removed goes everywhere, but the files stay, and the rider can come back from a file", async () => {
  const { app, browser, slot, files } = await twoPlaces();
  const saved = browser.riders.store("").loadAll();
  await browser.riders.rides("").save(ride("c1")); // not shared yet
  await app.sync.removeRider(slot);
  await browser.open();
  expect([app.riders.list(), browser.riders.list()]).toEqual([[], []]);
  expect([...files.keys()].filter((name) => name.endsWith(".fit"))).toHaveLength(2);
  browser.riders.store("").addAll(saved);
  await browser.open();
  await app.open();
  expect(app.riders.list().map(({ name }) => name)).toEqual(["Sam"]);
});

test("the same person who was made twice becomes one, also in the other place", async () => {
  const { folder } = memoryFolder();
  const [app, browser] = [place(folder), place(folder)];
  app.riders.store("").save(sam);
  await app.riders.rides("").save(ride("a1"));
  browser.riders.store("").save({ ...sam, riderKg: 71 });
  await browser.riders.rides("").save(ride("b1"));
  await app.open();
  await browser.open();
  await app.open();
  expect(app.riders.list()).toHaveLength(2);
  const [one, two] = browser.riders.list();
  await browser.sync.combine(one!.slot, two!.slot);
  await browser.riders.rides(one!.slot).save(ride("d1"));
  await browser.open();
  await app.riders.rides("").save(ride("e1")); // the app does not know yet
  for (const each of [app, browser, app]) await each.open();
  for (const { riders } of [app, browser]) {
    expect(riders.list()).toHaveLength(1);
    expect(riders.list()[0]!.riderKg).toBe(71);
    expect((await riders.rides(riders.list()[0]!.slot).list()).map(({ id }) => id).sort()).toEqual(["a1", "b1", "d1", "e1"]);
  }
});

test("damaged files change nothing here, and strange names are not used", async () => {
  const { app, browser, files, slot } = await twoPlaces();
  const id = browser.riders.list()[0]!.id!;
  files.set(`riders/${id}/data.json`, new TextEncoder().encode('{"profile":'));
  files.set(`riders/${id}/routes/bad.json`, new TextEncoder().encode('{"id":"bad"}'));
  files.set("riders/..%2f/data.json", new TextEncoder().encode(JSON.stringify({ profile: sam })));
  await browser.open();
  await app.open();
  expect(app.riders.list()).toHaveLength(1);
  expect(app.riders.store(slot).load()).toEqual(expect.objectContaining(sam));
  expect(files.has(`riders/${id}/data-damaged.json`)).toBe(true);
  expect(await app.riders.routes(slot).list()).toHaveLength(1);
});

test("a folder of a newer version is left alone", async () => {
  const { files, folder } = memoryFolder();
  files.set("watt-fee.json", new TextEncoder().encode('{"version":2}'));
  const one = place(folder);
  one.riders.store("").save(sam);
  await expect(one.open()).rejects.toThrow("newer version");
  expect(files.size).toBe(1);
});

test("a copy is made before anything is combined for the first time", async () => {
  const { files, folder } = memoryFolder();
  const one = place(folder);
  one.riders.store("").save(sam);
  await one.sync.start("today");
  const [copy] = [...files.keys()].filter((name) => name.startsWith("safety-copies/today/"));
  expect(new TextDecoder().decode(files.get(copy!))).toContain('"watt-fee-backup"');
});

test("combining is the same in any order, and keeps what this version does not know", () => {
  const a = { theme: "dark", profile: { riderKg: 70, bikeKg: 8, x: 1 }, changed: { "profile.riderKg": 5 } };
  const b = { sound: 3, profile: { riderKg: 75, bikeKg: 8 }, changed: { "profile.riderKg": 9 } };
  const both = { theme: "dark", sound: 3, profile: { riderKg: 75, bikeKg: 8, x: 1 }, changed: { "profile.riderKg": 9 } };
  expect(merged(a, b)).toEqual(both);
  expect(merged(b, a)).toEqual(both);
});
