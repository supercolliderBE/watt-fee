// SPDX-License-Identifier: AGPL-3.0-or-later
import type { LoadControl } from "../load-control.ts";
import type { HillControl } from "./hill-control.ts";

/** Lets a training program take the trainer over from the hills, and gives it back. */
export class TargetControl {
  private load: Pick<LoadControl, "setTargetPower" | "release" | "onEvent">;
  private hills: Pick<HillControl, "startEasy">;
  private sentW: number | undefined;

  constructor(load: Pick<LoadControl, "setTargetPower" | "release" | "onEvent">, hills: Pick<HillControl, "startEasy">) {
    this.load = load;
    this.hills = hills;
    load.onEvent(() => (this.sentW = undefined)); // released or failed, so it must be sent again
  }

  /** Call often. It sends only what is new. */
  hold(watts: number): void {
    if (watts === this.sentW) return;
    this.sentW = watts;
    this.load.setTargetPower(watts);
  }

  /** Makes the trainer easy, once, after which the hills can start. */
  letGo(): void {
    if (this.sentW === undefined) return;
    this.sentW = undefined;
    this.load.release();
    this.hills.startEasy();
  }

  /** The trainer was lost or has just connected, and holds nothing. */
  forget(): void {
    this.sentW = undefined;
  }
}
