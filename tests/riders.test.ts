// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { Riders } from "../src/adapters/storage/riders.ts";
import { fileNameOf } from "../src/ui/save-file.ts";

function fake(saved: Record<string, string> = {}) {
  const items = new Map(Object.entries(saved));
  return {
    items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key), key: (i: number) => [...items.keys()][i] ?? null, get length() { return items.size; },
  };
}
const FIRST = '{"version":1,"profile":{"name":"Sam","riderKg":70,"bikeKg":8}}';

test("somebody who rode before there were more riders is the first rider, and is not asked", () => {
  const riders = new Riders(fake({ "watt-fee.data": FIRST, "other.app": "x" }), fake());
  expect(riders.list()).toEqual([{ slot: "", id: undefined, name: "Sam", riderKg: 70 }]);
  expect(riders.chosen()).toBe("");
});

test("a second rider gets their own place, and the first stays as they were", () => {
  const storage = fake({ "watt-fee.data": FIRST });
  const session = fake();
  const riders = new Riders(storage, session);
  const slot = riders.newSlot();
  riders.store(slot).addAll({ riderId: "abc", profile: { name: "Kim", riderKg: 60, bikeKg: 7 } });
  expect(storage.items.get("watt-fee.data")).toBe(FIRST);
  expect(riders.list().map(({ name, id }) => [name, id])).toEqual([["Sam", undefined], ["Kim", "abc"]]);
  expect(riders.chosen()).toBeUndefined();
  riders.choose(slot);
  expect(new Riders(storage, session).chosen()).toBe(slot); // after the page is loaded again
  expect(new Riders(storage, fake()).chosen()).toBeUndefined(); // in a new tab
  riders.askAgain();
  expect(riders.chosen()).toBeUndefined();
});

test("a lonely rider is asked only on request, and nobody is known on the first visit", () => {
  const riders = new Riders(fake({ "watt-fee.data": FIRST }), fake());
  riders.askAgain();
  expect(riders.chosen()).toBeUndefined();
  const empty = new Riders(fake(), fake());
  expect([empty.list(), empty.chosen(), empty.newSlot()]).toEqual([[], undefined, ""]);
});

test("the name of a rider is safe in a file name", () => {
  expect(["Kim", " Zoë de Vries ", "../a:b", "李", "?!", undefined].map((name) => `x-${fileNameOf(name)}1`)).toEqual(["x-Kim-1", "x-Zoë-de-Vries-1", "x-a-b-1", "x-李-1", "x-1", "x-1"]);
});

test("a training program is kept when a route is chosen, but not when the game is opened again", () => {
  const session = fake();
  new Riders(fake(), session).keepProgram("w");
  expect(new Riders(fake(), session).takeProgram()).toBe("w");
  expect(new Riders(fake(), session).takeProgram()).toBeUndefined();
});
