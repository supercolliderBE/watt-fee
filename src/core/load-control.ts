// SPDX-License-Identifier: AGPL-3.0-or-later
import { PowerGuard, type ReleaseReason } from "./power-guard.ts";
import { clamp, LIMITS, type Trainer } from "./trainer.ts";

const STEP_MS = 500;
const RAMP_STEPS = 6; // 3 seconds

export type LoadEvent =
  | { type: "released"; reason: ReleaseReason }
  | { type: "release-failed" | "not-set"; error: unknown };

type ControlledTrainer = Pick<Trainer,
  "setGradient" | "setResistance" | "setTargetPower" | "release" | "disconnect" | "onReading" | "onStateChange">;

/**
 * Sets the trainer's load safely. Target power changes gradually, and is released when the
 * rider can no longer hold it. Send every load through here, not to the trainer directly.
 */
export class LoadControl {
  private trainer: ControlledTrainer;
  private listeners = new Set<(event: LoadEvent) => void>();
  /** Present only while a target power is active. */
  private power: { nowW: number; goalW: number; stepW: number; guard: PowerGuard } | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(trainer: ControlledTrainer) {
    this.trainer = trainer;
    trainer.onStateChange((state) => {
      if (state !== "connected") this.endPower();
    });
    trainer.onReading((reading) => {
      const reason = this.power?.guard.check(reading, this.power.nowW);
      if (reason) this.releaseBecause(reason);
    });
  }

  setGradient(percent: number): void {
    this.endPower();
    this.report("not-set", this.trainer.setGradient(percent));
  }

  setResistance(percent: number): void {
    this.endPower();
    this.report("not-set", this.trainer.setResistance(percent));
  }

  /** Moves to the target in about 3 seconds, starting from 0 W after another kind of load. */
  setTargetPower(watts: number): void {
    if (Number.isNaN(watts)) throw new RangeError("Target power must be a number");
    const goalW = clamp(watts, LIMITS.powerW);
    if (!this.power) {
      this.power = { nowW: 0, goalW, stepW: 0, guard: new PowerGuard(Date.now()) };
      this.timer = setInterval(() => this.step(), STEP_MS);
    }
    this.power.goalW = goalW;
    this.power.stepW = Math.abs(goalW - this.power.nowW) / RAMP_STEPS;
  }

  release(): void {
    this.endPower();
    this.report("release-failed", this.trainer.release());
  }

  disconnect(): Promise<void> {
    this.endPower();
    return this.trainer.disconnect();
  }

  onEvent(cb: (event: LoadEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private step(): void {
    const { power } = this;
    if (!power) return;
    const reason = power.guard.checkData(Date.now());
    if (reason) return this.releaseBecause(reason);
    if (power.nowW === power.goalW) return;

    const left = power.goalW - power.nowW;
    power.nowW = Math.abs(left) <= power.stepW * 1.01 ? power.goalW : power.nowW + Math.sign(left) * power.stepW;
    this.report("not-set", this.trainer.setTargetPower(power.nowW));
  }

  private releaseBecause(reason: ReleaseReason): void {
    this.release();
    this.emit({ type: "released", reason });
  }

  private endPower(): void {
    clearInterval(this.timer);
    this.power = undefined;
  }

  private report(type: "release-failed" | "not-set", work: Promise<void>): void {
    work.catch((error: unknown) => this.emit({ type, error }));
  }

  private emit(event: LoadEvent): void {
    for (const cb of this.listeners) cb(event);
  }
}
