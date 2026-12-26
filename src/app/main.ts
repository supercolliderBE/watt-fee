// SPDX-License-Identifier: AGPL-3.0-or-later
import { TacxTrainer } from "../adapters/devices/tacx-trainer.ts";
import { LoadControl } from "../core/load-control.ts";
import { showTrainerPage } from "../ui/trainer-page.ts";

if ("bluetooth" in navigator) {
  const trainer = new TacxTrainer(navigator.bluetooth);
  showTrainerPage(document.body, { trainer, load: new LoadControl(trainer) });
} else {
  showTrainerPage(document.body, undefined);
}
