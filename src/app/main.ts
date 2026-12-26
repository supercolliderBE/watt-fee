// SPDX-License-Identifier: AGPL-3.0-or-later
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateStrap } from "../adapters/devices/heart-rate-strap.ts";
import { LoadControl } from "../core/load-control.ts";
import { showTrainerPage } from "../ui/trainer-page.ts";

if ("bluetooth" in navigator) {
  const trainer = new BluetoothTrainer(navigator.bluetooth);
  showTrainerPage(document.body, {
    trainer, load: new LoadControl(trainer), strap: new HeartRateStrap(navigator.bluetooth),
  });
} else {
  showTrainerPage(document.body, undefined);
}
