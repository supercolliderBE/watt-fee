// SPDX-License-Identifier: AGPL-3.0-or-later
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateMonitor } from "../adapters/devices/heart-rate-monitor.ts";
import { Riders } from "../adapters/storage/riders.ts";
import { LoadControl } from "../core/load-control.ts";
import type { RiderProfile } from "../core/profile.ts";
import { showTrainerPage } from "../ui/trainer-page.ts";
import { findRider } from "./find-rider.ts";

if ("bluetooth" in navigator) {
  const trainer = new BluetoothTrainer(navigator.bluetooth);
  const riders = new Riders(localStorage, sessionStorage);
  const found = await findRider(riders);
  const store = riders.store(found.slot);
  let { profile } = found;
  let isSaved = !found.problem;
  const useProfile = async (changed: RiderProfile) => {
    profile = changed;
    try {
      store.save(changed);
      isSaved = true;
    } catch {
      isSaved = false; // the page says so
    }
    await trainer.setRider(changed.riderKg, changed.bikeKg);
  };
  await trainer.setRider(profile.riderKg, profile.bikeKg);
  showTrainerPage(document.body, {
    trainer, load: new LoadControl(trainer), strap: new HeartRateMonitor(navigator.bluetooth),
    rider: { get: () => ({ ...profile, isSaved }), change: useProfile },
  });
} else {
  showTrainerPage(document.body, undefined);
}
