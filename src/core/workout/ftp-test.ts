// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIMITS } from "../trainer.ts";
import type { WorkoutRun } from "./workout-run.ts";
import { durationOf, FTP_W, type Workout, type WorkoutStep } from "./workout.ts";

const WARM_UP_S = 300;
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
const RAMP_TESTS = [RAMP_TEST, LIGHT_RAMP_TEST];

const TWENTY_MINUTES_S = 1200;
const PART_OF_TWENTY_MINUTES = 0.95; // the usual estimate for this kind of test
/** Seconds without measured power that may be missing from the 20 minutes. */
const MOST_MISSING_S = 60;
const easy = (durationS: number, power: number): WorkoutStep => ({ durationS, power: { from: power, to: power } });
const LONG_WARM_UP: WorkoutStep[] = [
  { durationS: 480, power: { from: 0.45, to: 0.72 } },
  ...[1, 2, 3].flatMap(() => [easy(60, 0.98), easy(60, 0.5)]),
  easy(120, 0.55),
  easy(300, 1.06), // takes away the first freshness, which would make the result too high
  easy(360, 0.5),
];
const LONG_WARM_UP_S = durationOf({ steps: LONG_WARM_UP });

/** The rider sets the power, so there is no limit to what it can find. */
export const TWENTY_MINUTE_TEST: Workout = {
  id: "twenty-minute-test", name: "FTP test, 20 minutes",
  steps: [...LONG_WARM_UP, { durationS: TWENTY_MINUTES_S, isSteady: true }],
  cues: [
    { atS: 5, text: "Warm up, nice and easy" },
    { atS: LONG_WARM_UP_S - 660, text: "5 hard minutes. Keep a reserve" },
    { atS: LONG_WARM_UP_S - 30, text: "Soon: 20 minutes, your own pace" },
    { atS: LONG_WARM_UP_S, text: "Do not start too fast" },
    { atS: LONG_WARM_UP_S + 600, text: "Halfway. Keep it steady" },
    { atS: LONG_WARM_UP_S + 1020, text: "3 minutes left. More, if you can" },
    { atS: LONG_WARM_UP_S + 1140, text: "Last minute. Everything you have!" },
  ],
};
export const FTP_TESTS = [RAMP_TEST, LIGHT_RAMP_TEST, TWENTY_MINUTE_TEST];

const isSame = (a: Workout, b: Workout) => a.steps === b.steps; // a test in a collection has an id of its own
export const isFtpTest = (workout: Workout): boolean => FTP_TESTS.some((test) => isSame(test, workout));
const isRampTest = (workout: Workout): boolean => RAMP_TESTS.some((test) => isSame(test, workout));

/** The highest FTP that a ramp test can find. Undefined for other programs. */
export const highestFtp = (workout: Workout): number | undefined => (isRampTest(workout) ? Math.round(workout.steps.at(-1)!.power!.to * PART_OF_BEST_MINUTE) : undefined);

/** Which test suits this rider best. */
export const suitableTest = ({ riderKg, ftpW }: { riderKg: number; ftpW?: number | undefined }): Workout => {
  if (ftpW === undefined ? riderKg < 60 : ftpW < 170) return LIGHT_RAMP_TEST;
  return ftpW !== undefined && ftpW > 280 ? TWENTY_MINUTE_TEST : RAMP_TEST;
};

/** Watches an FTP test, and measures the rider after the warm-up. */
export abstract class FtpTestResult {
  protected run: WorkoutRun;
  /** When the warm-up ends. */
  protected abstract startS: number;
  /** What was measured, such as "best minute". */
  abstract readonly what: string;
  protected abstract part: number;
  /** The power that the FTP is a part of. */
  protected abstract measuredW: number | undefined;

  constructor(run: WorkoutRun) {
    this.run = run;
  }

  /** `powerW` is absent if it is not measured. */
  add(elapsedS: number, powerW: number | undefined): void {
    if (this.hasStarted && !this.run.isWaiting) this.measure(elapsedS, powerW);
  }

  protected abstract measure(elapsedS: number, powerW: number | undefined): void;

  /** Whether the warm-up is over. */
  get hasStarted(): boolean {
    return this.run.elapsedS > this.startS;
  }

  /** Resting would spoil the result, so after the warm-up the first stop is the end. */
  get isOver(): boolean {
    return this.run.isDone || (this.hasStarted && this.run.isWaiting);
  }

  /** Undefined if too little was measured, or if the number cannot be right. */
  get result(): { ftpW: number; measuredW: number; percent: number } | undefined {
    const { measuredW, part } = this;
    const ftpW = Math.round((measuredW ?? 0) * part);
    return measuredW !== undefined && ftpW >= FTP_W.min && ftpW <= FTP_W.max ? { ftpW, measuredW: Math.round(measuredW), percent: part * 100 } : undefined;
  }

  /** Something to show the rider during the test. */
  get note(): string | undefined {
    return undefined;
  }
}

class RampTestResult extends FtpTestResult {
  readonly what = "best minute";
  protected startS = WARM_UP_S;
  protected part = PART_OF_BEST_MINUTE;
  protected measuredW: number | undefined;
  /** One average for each of the last seconds, at most a minute. */
  private seconds: number[] = [];
  private second = { joules: 0, durationS: 0 };

  protected measure(elapsedS: number, powerW: number | undefined): void {
    if (powerW === undefined) {
      this.seconds = []; // a new minute has to start
      this.second = { joules: 0, durationS: 0 };
      return;
    }
    this.second.joules += powerW * elapsedS;
    this.second.durationS += elapsedS;
    if (this.second.durationS < 1) return;
    this.seconds.push(this.second.joules / this.second.durationS);
    this.second = { joules: 0, durationS: 0 };
    if (this.seconds.length > MINUTE_S) this.seconds.shift();
    if (this.seconds.length === MINUTE_S) this.measuredW = Math.max(this.measuredW ?? 0, this.seconds.reduce((a, b) => a + b) / MINUTE_S);
  }
}

class TwentyMinuteResult extends FtpTestResult {
  readonly what = "average of 20 minutes";
  protected startS = LONG_WARM_UP_S;
  protected part = PART_OF_TWENTY_MINUTES;
  private joules = 0;
  private durationS = 0;

  protected measure(elapsedS: number, powerW: number | undefined): void {
    if (powerW === undefined) return;
    this.joules += powerW * elapsedS;
    this.durationS += elapsedS;
  }

  protected get measuredW(): number | undefined {
    return this.run.isDone && this.durationS >= TWENTY_MINUTES_S - MOST_MISSING_S ? this.joules / this.durationS : undefined;
  }

  override get note(): string | undefined {
    return this.durationS < 5 ? undefined : `Average so far: ${Math.round(this.joules / this.durationS)} W`;
  }
}

export const watchTest = (run: WorkoutRun): FtpTestResult => (isRampTest(run.workout) ? new RampTestResult(run) : new TwentyMinuteResult(run));
