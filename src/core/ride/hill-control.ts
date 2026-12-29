// SPDX-License-Identifier: AGPL-3.0-or-later
import type { LoadControl } from "../load-control.ts";
import { clamp, LIMITS } from "../trainer.ts";

const INTERVAL_MS = 1000; // SPEC.md 3.4: at most one gradient a second
const MAX_CHANGE = 2; // % in one second
export const DEFAULT_HILL_FEEL = 0.5;

/** Lets the rider feel the road's gradient through the trainer. */
export class HillControl {
  /** How much of each hill is felt, from 0 to 1. It does not change the rider's speed. */
  feel = DEFAULT_HILL_FEEL;
  private load: Pick<LoadControl, "setGradient" | "release" | "onEvent">;
  private released = false;
  /** What the trainer was told last. */
  private sentPercent = 0;
  private mustRepeat = false;
  private lastAt = -Infinity;

  constructor(load: Pick<LoadControl, "setGradient" | "release" | "onEvent">) {
    this.load = load;
    load.onEvent(() => (this.mustRepeat = true)); // something failed, so the trainer may feel different
  }

  get isReleased(): boolean {
    return this.released;
  }

  get trainerPercent(): number {
    return this.sentPercent;
  }

  /** Call often. It sends only when there is something new, and moves gradually. */
  update(roadPercent: number, now: number, feel = this.feel): void {
    if (this.released || now - this.lastAt < INTERVAL_MS) return;
    const goal = clamp(roadPercent * feel, LIMITS.gradientPercent);
    const step = clamp(goal - this.sentPercent, { min: -MAX_CHANGE, max: MAX_CHANGE });
    const next = Math.round((this.sentPercent + step) * 10) / 10;
    if (next === this.sentPercent && !this.mustRepeat) return;
    this.lastAt = now;
    this.mustRepeat = false;
    this.sentPercent = next;
    this.load.setGradient(next);
  }

  /** Easy pedalling until resume(). */
  release(): void {
    this.released = true;
    this.sentPercent = 0;
    this.load.release();
  }

  resume(): void {
    this.released = false;
  }

  /** After connecting, when the trainer is at an easy load. */
  startEasy(): void {
    this.sentPercent = 0;
    this.mustRepeat = false;
    if (this.released) this.load.release();
  }
}
