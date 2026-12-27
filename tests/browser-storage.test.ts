// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { BrowserStorage } from "../src/adapters/storage/browser-storage.ts";

const KEY = "watt-fee.data";
/** Like a browser's storage, which survives closing the page. */
function fakeStorage(saved?: string) {
  const items = new Map<string, string>(saved === undefined ? [] : [[KEY, saved]]);
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

test("nothing is known on the first visit, and the weight is remembered after that", () => {
  const storage = fakeStorage();
  expect(new BrowserStorage(storage).load()).toBeUndefined();
  new BrowserStorage(storage).save({ riderKg: 68.5, bikeKg: 9 });
  expect(new BrowserStorage(storage).load()).toEqual({ riderKg: 68.5, bikeKg: 9 });
});

test("version 1 of the format can always be read", () => {
  expect(new BrowserStorage(fakeStorage('{"version":1,"profile":{"riderKg":70,"bikeKg":8}}')).load()).toEqual({ riderKg: 70, bikeKg: 8 });
});

test("saving keeps the version and everything it does not know", () => {
  const storage = fakeStorage('{"version":2,"theme":"dark","profile":{"riderKg":70,"bikeKg":8,"ftpW":210}}');
  new BrowserStorage(storage).save({ riderKg: 71, bikeKg: 8 });
  expect(JSON.parse(storage.items.get(KEY)!)).toEqual({ version: 2, theme: "dark", profile: { riderKg: 71, bikeKg: 8, ftpW: 210 }, changed: { "profile.riderKg": expect.any(Number) } });
});

test("the FTP is a part of the profile, and can be changed and taken away", () => {
  const store = new BrowserStorage(fakeStorage('{"version":1,"profile":{"riderKg":70,"bikeKg":8,"ftpW":210}}'));
  expect(store.load()?.ftpW).toBe(210);
  store.save({ riderKg: 70, bikeKg: 8, ftpW: 220 });
  expect(store.loadFtp()).toBe(220);
  store.saveFtp(230); // when a training program starts
  expect(store.load()?.ftpW).toBe(230);
  store.save({ riderKg: 70, bikeKg: 8, ftpW: undefined });
  expect(store.loadFtp()).toBeUndefined();
  store.saveFtp(5000);
  expect(store.load()).toEqual({ riderKg: 70, bikeKg: 8 }); // impossible, but the rest is fine
});

test("remembers which rider was chosen, and only knows those that exist", () => {
  const store = new BrowserStorage(fakeStorage());
  store.save({ riderKg: 70, bikeKg: 8, look: "female" });
  expect(store.load()?.look).toBe("female");
  expect(new BrowserStorage(fakeStorage('{"profile":{"riderKg":70,"bikeKg":8,"look":"penguin"}}')).load()?.look).toBeUndefined();
});

test("damaged or impossible data means asking again, and can be replaced", () => {
  for (const bad of ["", "{", "null", "[]", '{"profile":null}', '{"profile":{"riderKg":"70","bikeKg":8}}', '{"profile":{"riderKg":0,"bikeKg":8}}']) {
    const storage = fakeStorage(bad);
    expect(new BrowserStorage(storage).load(), bad).toBeUndefined();
    new BrowserStorage(storage).save({ riderKg: 70, bikeKg: 8 });
    expect(new BrowserStorage(storage).load(), bad).toEqual({ riderKg: 70, bikeKg: 8 });
  }
});

test("remembers how strong hills feel, beside the profile", () => {
  const storage = fakeStorage('{"version":1,"profile":{"riderKg":70,"bikeKg":8}}');
  const store = new BrowserStorage(storage);
  expect(store.loadHillFeel()).toBeUndefined();
  store.saveHillFeel(0.7);
  expect(store.loadHillFeel()).toBe(0.7);
  expect(store.load()).toEqual({ riderKg: 70, bikeKg: 8 });
  for (const bad of ['{"settings":null}', '{"settings":{"hillFeel":5}}', '{"settings":{"hillFeel":"1"}}']) {
    expect(new BrowserStorage(fakeStorage(bad)).loadHillFeel(), bad).toBeUndefined();
  }
});

test("remembers the power for estimates, beside how hills feel", () => {
  const storage = fakeStorage();
  const store = new BrowserStorage(storage);
  store.saveHillFeel(0.7);
  store.saveSteadyPower(180);
  expect([store.loadSteadyPower(), store.loadHillFeel()]).toEqual([180, 0.7]);
  for (const bad of ["5", "9999", '"150"', "null"]) {
    expect(new BrowserStorage(fakeStorage(`{"settings":{"steadyPowerW":${bad}}}`)).loadSteadyPower(), bad).toBeUndefined();
  }
});

test("remembers the route that was ridden last", () => {
  const store = new BrowserStorage(fakeStorage());
  expect(store.loadRouteId()).toBeUndefined();
  store.saveRouteId("abc");
  expect(store.loadRouteId()).toBe("abc");
});

test("remembers the rider's name, which can be removed again and never blocks a ride", () => {
  const storage = fakeStorage();
  const store = new BrowserStorage(storage);
  store.save({ name: "Sam", riderKg: 70, bikeKg: 8 });
  expect(store.load()?.name).toBe("Sam");
  store.save({ name: undefined, riderKg: 70, bikeKg: 8 });
  expect(store.load()?.name).toBeUndefined();
  for (const bad of ["5", "null", '"  "']) {
    const saved = `{"profile":{"name":${bad},"riderKg":70,"bikeKg":8}}`;
    expect(new BrowserStorage(fakeStorage(saved)).load(), bad).toEqual({ riderKg: 70, bikeKg: 8 });
  }
});

test("remembers how loud the game is, also when it is silent", () => {
  const store = new BrowserStorage(fakeStorage());
  expect(store.loadVolume()).toBeUndefined();
  store.saveVolume(0);
  expect(store.loadVolume()).toBe(0);
  for (const bad of ["5", "-1", '"1"', "null"]) {
    expect(new BrowserStorage(fakeStorage(`{"settings":{"volume":${bad}}}`)).loadVolume(), bad).toBeUndefined();
  }
});
