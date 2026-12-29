// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIMITS } from "../trainer.ts";
import type { WorkoutRun } from "./workout-run.ts";
import { FTP_W, type Workout, type WorkoutStep } from "./workout.ts";

export const WARM_UP_S = 300;
const MINUTE_S = 60;
const PART_OF_BEST_MINUTE = 0.75; // the usual estimate for this kind of test

const rampTest = (id: string, name: string, warmUp: { from: number; to: number }, ramp: { fromW: number; stepW: number; toW: number }): Workout => {
  const steps: WorkoutStep[] = [{ durationS: WARM_UP_S, power: { ...warmUp, isWatts: true } }];
  for (let watts = ramp.fromW; watts <= ramp.toW; watts += ramp.stepW) steps.push({ durationS: MINUTE_S, power: { from: watts, to: watts, isWatts: true } });
  return {
    id, name, steps,
    cues: [
      { atS: 5, text: "Warm up, nice and easy" },
      { atS: WARM_UP_S - 20, text: "The test starts soon" },
      { atS: WARM_UP_S, text: "Go on as long as you can" },
    ],
  };
};

/** In watts, because the rider's FTP is what we want to know. */
export const RAMP_TEST = rampTest("ramp-test", "FTP test", { from: 50, to: 90 }, { fromW: 100, stepW: 20, toW: LIMITS.powerW.max });
/** Starts easier and climbs more slowly. */
export const LIGHT_RAMP_TEST = rampTest("ramp-test-light", "FTP test, light", { from: 30, to: 50 }, { fromW: 50, stepW: 10, toW: 250 });
export const RAMP_TESTS = [RAMP_TEST, LIGHT_RAMP_TEST];

/** Also if it is a ride of a collection. */
export const isRampTest = (workout: Workout): boolean => RAMP_TESTS.some(({ steps }) => steps === workout.steps);

/** The highest FTP that a test can find. */
export const highestFtp = ({ steps }: Workout): number => Math.round(steps.at(-1)!.power!.to * PART_OF_BEST_MINUTE);

/** Whether the lighter test suits this rider better. */
export const suitsLightTest = ({ riderKg, ftpW }: { riderKg: number; ftpW?: number | undefined }): boolean => (ftpW === undefined ? riderKg < 60 : ftpW < 170);

/** Watches a ramp test, and finds the rider's best minute after the warm-up. */
export class RampTestResult {
  private run: WorkoutRun;
  /** One average for each of the last seconds, at most a minute. */
  private seconds: number[] = [];
  private part = { joules: 0, durationS: 0 };
  private best: number | undefined;

  constructor(run: WorkoutRun) {
    this.run = run;
  }

  /** `powerW` is absent if it is not measured. Then a new minute has to start. */
  add(elapsedS: number, powerW: number | undefined): void {
    if (!this.isOnRamp || this.run.isWaiting) return;
    if (powerW === undefined) {
      this.seconds = [];
      this.part = { joules: 0, durationS: 0 };
      return;
    }
    this.part.joules += powerW * elapsedS;
    this.part.durationS += elapsedS;
    if (this.part.durationS < 1) return;
    this.seconds.push(this.part.joules / this.part.durationS);
    this.part = { joules: 0, durationS: 0 };
    if (this.seconds.length > MINUTE_S) this.seconds.shift();
    if (this.seconds.length === MINUTE_S) this.best = Math.max(this.best ?? 0, this.seconds.reduce((a, b) => a + b) / MINUTE_S);
  }

  private get isOnRamp(): boolean {
    return this.run.elapsedS > WARM_UP_S;
  }

  /** Resting would spoil the result, so after the warm-up the first stop is the end. */
  get isOver(): boolean {
    return this.run.isDone || (this.isOnRamp && this.run.isWaiting);
  }

  get bestMinuteW(): number | undefined {
    return this.best === undefined ? undefined : Math.round(this.best);
  }

  /** Undefined without a whole minute, or if the number cannot be right. */
  get ftpW(): number | undefined {
    const ftpW = Math.round((this.best ?? 0) * PART_OF_BEST_MINUTE);
    return ftpW >= FTP_W.min && ftpW <= FTP_W.max ? ftpW : undefined;
  }
}
