// SPDX-License-Identifier: AGPL-3.0-or-later
import { BackupProblem, LARGEST_BACKUP_BYTES, readBackup } from "../adapters/storage/backup.ts";
import { workoutsIn } from "../adapters/storage/browser-storage.ts";
import type { FolderSync } from "../adapters/storage/folder-sync.ts";
import type { Riders } from "../adapters/storage/riders.ts";
import { forgetMaps } from "../adapters/terrain/saved-maps.ts";
import { cleanName, isProfile, type RiderProfile } from "../core/profile.ts";
import { DEFAULT_WEIGHT } from "../core/trainer.ts";
import { showFolder, type FolderView } from "../ui/folder-menu.ts";
import { showDataMenu, type FoundData } from "../ui/data-menu.ts";
import { askProfile } from "../ui/profile-form.ts";
import { addPart } from "../ui/ride-screen.ts";
import { askRider, nameOf } from "../ui/rider-list.ts";

/** Finds out who is riding, and asks only if that is needed. `problem` tells why a new rider could not be saved. */
export async function findRider(riders: Riders, { sync, view }: { sync?: FolderSync; view?: FolderView } = {}): Promise<{ slot: string; profile: RiderProfile; problem?: unknown }> {
  const addLoading = (page: HTMLElement) => {
    if (view && view.kind !== "app") showFolder(addPart(page, "apart"), view);
    addPart(page, "apart", "p").textContent = "Do you have your data in a file, from another computer or browser?";
    showDataMenu(page, { read: dataReader(riders), isBusy: () => false });
  };
  const save = (slot: string, profile: RiderProfile) => {
    try {
      riders.store(slot).save(profile);
      riders.choose(slot);
    } catch (problem) {
      return { slot, profile, problem };
    }
    return { slot, profile };
  };
  const all = riders.list();
  let slot = riders.chosen();
  if (slot === undefined && all.length > 0) {
    const isShared = sync !== undefined;
    slot = await askRider(document.body, all, isShared, async (removed) => {
      const routes = await riders.routes(removed).list().catch(() => undefined);
      await (sync ? sync.removeRider(removed) : riders.remove(removed));
      await forgetMaps(routes?.map(({ id }) => id)).catch(() => {}); // the maps show where their routes are; without a place to save them there are none
    }, async (into, from) => {
      if (sync) await sync.combine(into, from);
      else {
        await riders.combine(into, from);
        await riders.remove(from);
      }
      keep(() => riders.choose(into));
      location.reload();
    }, addLoading);
  }
  const known = slot === undefined ? undefined : riders.store(slot).load();
  if (slot !== undefined && known) {
    keep(() => riders.choose(slot));
    if (known.name) return { slot, profile: known };
    // Saved before a name was asked.
    const named = await askProfile(document.body, known, { title: "What is your name?", text: "It shows whose profile this is, also when you take it to another computer." }, () => {});
    return save(slot, named);
  }
  const made = riders.newSlot();
  const profile = await askProfile(document.body, { bikeKg: DEFAULT_WEIGHT.bikeKg }, { title: "Welcome!", text: "A few questions before your first ride." }, (page) => {
    addLoading(page);
    if (riders.list().length === 0) return;
    const back = addPart(page, "wide", "button");
    back.textContent = "Back to all riders";
    back.addEventListener("click", () => {
      keep(() => riders.askAgain());
      location.reload();
    });
  });
  return save(made, profile);
}

/** Without a place to keep the choice, the game asks again next time. */
const keep = (choice: () => void) => {
  try {
    choice();
  } catch { /* not allowed by the browser */ }
};

/** Reads a file with everything of one rider. It never changes another rider who is already here. */
export const dataReader = (riders: Riders) => async (file: File): Promise<FoundData> => {
  if (file.size > LARGEST_BACKUP_BYTES) throw new BackupProblem("This file is too large to be saved data from this game.");
  const { data, routes, rides } = readBackup(await file.text());
  const { profile } = data;
  if (!isProfile(profile)) throw new BackupProblem("There is no rider in this file.");
  const here = riders.list();
  const same = here.find(({ id }) => id !== undefined && id === data.riderId);
  const loadInto = async (slot: string, isNew: boolean) => {
    const rideTable = riders.rides(slot);
    // The routes and rides go first: if there is no room for them, the settings stay as they are.
    const table = riders.routes(slot);
    try {
      for (const route of routes) await table.save(route);
      const ends = new Map((await rideTable.list()).map(({ id, summary }) => [id, summary.endS]));
      for (const ride of rides) if (!(ends.get(ride.id)! >= ride.summary.endS)) await rideTable.save(ride); // the longer of two copies stays
      riders.store(slot).addAll(isNew && same ? { ...data, riderId: undefined } : data);
    } catch (error) {
      if (isNew) await riders.remove(slot).catch(() => {});
      throw error;
    }
    keep(() => riders.choose(slot));
    location.reload();
  };
  return {
    name: cleanName(profile.name), riderKg: profile.riderKg, routes: routes.length, rides: rides.length, workouts: workoutsIn(data).length,
    others: here.filter((rider) => rider !== same).map(nameOf),
    add: () => loadInto(riders.newSlot(), true),
    ...(same && { update: { name: nameOf(same), load: () => loadInto(same.slot, false) } }),
  };
};
