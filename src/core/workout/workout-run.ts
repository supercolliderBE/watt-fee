// SPDX-License-Identifier: AGPL-3.0-or-later
import { clamp, LIMITS } from "../trainer.ts";
import { durationOf, type Workout, type WorkoutStep } from "./workout.ts";

const STEADY_S = 3; // how long the rider pedals before the program starts or goes on, or stands still before it waits
const CUE_S = 10;
export const INTENSITY = { min: 0.5, max: 1.5, step: 0.05 };

interface Pedalling {
  powerW: number | undefined;
  cadenceRpm: number | undefined;
}

/** Rides a training program. Its clock only runs while the rider pedals. It knows nothing about the trainer. */
export class WorkoutRun {
  readonly workout: Workout;
  readonly durationS: number;
  elapsedS = 0;
  private ftpW: number;
  private part = 1;
  private waiting = true;
  /** How long the rider has been doing the opposite: pedalling while it waits, or standing still while it runs. */
  private changedS = 0;

  /** `ftpW` is only used by steps that are a part of it. */
  constructor(workout: Workout, ftpW = 0) {
    this.workout = workout;
    this.ftpW = ftpW;
    this.durationS = durationOf(workout);
  }

  get isWaiting(): boolean {
    return this.waiting;
  }

  /** How long until it starts or goes on, while the rider has just begun to pedal. */
  get startsInS(): number | undefined {
    return this.waiting && this.changedS > 0 ? STEADY_S - this.changedS : undefined;
  }

  get isDone(): boolean {
    return this.elapsedS >= this.durationS;
  }

  /** Makes the whole program harder or easier: 1 is as planned. */
  get intensity(): number {
    return this.part;
  }

  set intensity(part: number) {
    this.part = Math.round(clamp(part, INTENSITY) * 100) / 100;
  }

  get step(): { index: number; leftS: number; step: WorkoutStep; next: WorkoutStep | undefined } {
    const { steps } = this.workout;
    let endS = 0;
    let index = -1;
    do endS += steps[++index]!.durationS;
    while (this.elapsedS >= endS && index < steps.length - 1);
    return { index, leftS: Math.max(0, endS - this.elapsedS), step: steps[index]!, next: steps[index + 1] };
  }

  /** What the rider should do now. Undefined in a free part, and at the end. */
  get targetW(): number | undefined {
    if (this.isDone) return undefined;
    const { step: { power, durationS }, leftS } = this.step;
    if (!power) return undefined;
    const { from, to } = this.watts(power);
    return Math.round(from + (to - from) * (1 - leftS / durationS));
  }

  get cue(): string | undefined {
    return this.workout.cues.findLast(({ atS }) => atS <= this.elapsedS && this.elapsedS < atS + CUE_S)?.text;
  }

  /** The power of a step in watts, within the safety limits. */
  watts({ from, to, isWatts }: NonNullable<WorkoutStep["power"]>): { from: number; to: number } {
    const inWatts = (power: number) => Math.round(clamp(power * (isWatts ? 1 : this.ftpW) * this.part, LIMITS.powerW));
    return { from: inWatts(from), to: inWatts(to) };
  }

  advance(elapsedS: number, { powerW = 0, cadenceRpm }: Pedalling): void {
    // Without a cadence, or with a sensor that is stuck at 0, power tells whether the rider pedals.
    const pedals = cadenceRpm ? cadenceRpm >= (this.waiting ? 50 : 20) : powerW >= (this.waiting ? 30 : 10);
    this.changedS = pedals === this.waiting ? this.changedS + elapsedS : 0;
    if (this.changedS >= STEADY_S) {
      this.waiting = !this.waiting;
      this.changedS = 0;
    }
    if (!this.waiting) this.elapsedS = Math.min(this.durationS, this.elapsedS + elapsedS);
  }

  /** Stands still until the rider pedals steadily, for example after a pause. */
  wait(): void {
    this.waiting = true;
    this.changedS = 0;
  }

  skipStep(): void {
    this.elapsedS = Math.min(this.durationS, this.elapsedS + this.step.leftS);
  }
}
