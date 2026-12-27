// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Surface } from "../route/surface.ts";
import { MOST_ROAD_FEEL_PERCENT, type Trainer } from "../trainer.ts";

export const DEFAULT_ROAD_FEEL = 0.5;
const STILL_MPS = 0.5;

/** Lets the rider feel cobbles and gravel, on a trainer that can do that. */
export class RoadFeel {
  /** From 0 to 1, where 1 is the most that this app allows. */
  feel = DEFAULT_ROAD_FEEL;
  private trainer: Pick<Trainer, "capabilities" | "setRoadFeel" | "onStateChange">;
  private onProblem: (error: unknown) => void;
  private sent = "off";

  constructor(trainer: Pick<Trainer, "capabilities" | "setRoadFeel" | "onStateChange">, onProblem: (error: unknown) => void) {
    this.trainer = trainer;
    this.onProblem = onProblem;
    trainer.onStateChange(() => (this.sent = "off")); // it starts at an easy load, without any shaking
  }

  /** Call often, with tarmac when the rider may not feel the road. It sends only what is new. */
  update(surface: Surface, speedMps: number): void {
    if (!this.trainer.capabilities.roadFeel) return;
    const percent = Math.round(this.feel * MOST_ROAD_FEEL_PERCENT);
    const isOn = surface !== "tarmac" && percent > 0 && speedMps > STILL_MPS;
    const wanted = isOn ? `${surface} ${percent}` : "off";
    if (wanted === this.sent) return;
    this.sent = wanted;
    this.trainer.setRoadFeel!(isOn ? surface : "tarmac", isOn ? percent : 0).catch(this.onProblem);
  }
}
