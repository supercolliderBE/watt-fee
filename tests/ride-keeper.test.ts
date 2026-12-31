// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, vi } from "vitest";
import { RideKeeper } from "../src/app/ride-keeper.ts";
import type { SavedRide } from "../src/core/ride/ride-recorder.ts";

/** Rides for some seconds, one moment for each. */
const ride = (keeper: RideKeeper, fromS: number, toS: number) => {
  for (let s = fromS; s < toS; s++) keeper.add({ timeS: 1_800_000_000 + s, distanceM: s * 8, speedMps: 8, heightM: 10, powerW: 150 }, s * 1000);
};
const settle = () => new Promise((done) => setTimeout(done));

test("a ride is kept while it goes on, but not when it is very short or has nothing new", async () => {
  const save = vi.fn(async (_: SavedRide) => {});
  const keeper = new RideKeeper({ save, share: undefined, failed: () => {} });
  keeper.routeName = "Test road";
  ride(keeper, 0, 9);
  await keeper.keep(true);
  expect(keeper.ride).toBeUndefined();
  expect(save).not.toHaveBeenCalled();
  ride(keeper, 9, 35);
  await settle();
  expect(save.mock.calls.map(([{ summary }]) => summary.endS - summary.startS)).toEqual([10, 20, 30]);
  expect(save.mock.lastCall![0]).toMatchObject({ id: keeper.id, routeName: "Test road", isPretend: false });
  await keeper.keep(true);
  await keeper.keep(true);
  expect(save).toHaveBeenCalledTimes(4);
});

test("a ride that cannot be kept is told once, and tried again", async () => {
  let isFull = true;
  const failed = vi.fn();
  const keeper = new RideKeeper({ save: async () => { if (isFull) throw new Error("full"); }, share: undefined, failed });
  ride(keeper, 0, 20);
  await keeper.keep(true);
  await keeper.keep(true);
  expect(failed).toHaveBeenCalledTimes(1);
  expect(keeper.couldNotSave).toBe(true);
  isFull = false;
  await keeper.keep(true);
  expect(keeper.couldNotSave).toBe(false);
});

test("a deleted ride does not come back, and the shared folder gets the end at once", async () => {
  const save = vi.fn(async () => {});
  const share = vi.fn(async () => {});
  const keeper = new RideKeeper({ save, share, failed: () => {} });
  ride(keeper, 0, 15);
  await keeper.keep(true);
  const shared = share.mock.calls.length;
  ride(keeper, 15, 19);
  await keeper.keep(true);
  expect(share).toHaveBeenCalledTimes(shared + 1);
  save.mockClear();
  keeper.isDeleted = true;
  ride(keeper, 19, 60);
  await keeper.keep(true);
  expect(save).not.toHaveBeenCalled();
});
