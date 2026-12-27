// SPDX-License-Identifier: AGPL-3.0-or-later
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateMonitor } from "../adapters/devices/heart-rate-monitor.ts";
import { BrowserStorage } from "../adapters/storage/browser-storage.ts";
import { LoadControl } from "../core/load-control.ts";
import type { RiderProfile } from "../core/profile.ts";
import { DEFAULT_WEIGHT } from "../core/trainer.ts";
import { askProfile } from "../ui/profile-form.ts";
import { showTrainerPage } from "../ui/trainer-page.ts";

if ("bluetooth" in navigator) {
  const trainer = new BluetoothTrainer(navigator.bluetooth);
  const store = new BrowserStorage(localStorage);
  let profile = store.load();
  let isSaved = true;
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
  if (profile) await trainer.setRider(profile.riderKg, profile.bikeKg);
  else await useProfile(await askProfile(document.body, { bikeKg: DEFAULT_WEIGHT.bikeKg }));
  showTrainerPage(document.body, {
    trainer, load: new LoadControl(trainer), strap: new HeartRateMonitor(navigator.bluetooth),
    rider: { get: () => ({ ...profile!, isSaved }), change: useProfile },
  });
} else {
  showTrainerPage(document.body, undefined);
}
