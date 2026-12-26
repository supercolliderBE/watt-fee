// SPDX-License-Identifier: AGPL-3.0-or-later
import { TacxTrainer } from "../adapters/devices/tacx-trainer.ts";
import { showTrainerPage } from "../ui/trainer-page.ts";

const trainer = "bluetooth" in navigator ? new TacxTrainer(navigator.bluetooth) : undefined;
showTrainerPage(document.body, trainer);
