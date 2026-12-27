// SPDX-License-Identifier: AGPL-3.0-or-later

/** What was measured in one second of a ride. Something that was not measured is absent. */
export interface RideSample {
  /** Whole seconds since 1970. */
  timeS: number;
  distanceM: number;
  speedMps: number;
  heightM: number;
  latitude?: number | undefined;
  longitude?: number | undefined;
  powerW?: number | undefined;
  cadenceRpm?: number | undefined;
  heartRateBpm?: number | undefined;
}

/** A ride in a few numbers. */
export interface RideSummary {
  startS: number;
  endS: number;
  /** Without the time that the rider stood still. */
  movingS: number;
  distanceM: number;
  climbM: number;
  descentM: number;
  /** The work done, if the power was measured. */
  workJ?: number;
  average: Partial<Record<Measured, number>>;
  highest: Partial<Record<Measured, number>>;
}
const MEASURED = ["speedMps", "powerW", "cadenceRpm", "heartRateBpm"] as const;
type Measured = (typeof MEASURED)[number];

/** Samples further apart than this have a stop between them. */
export const LONGEST_STEP_S = 3;
/** A greater change in height in one second is not riding, but starting the road again. */
const LARGEST_HEIGHT_STEP_M = 8;

/** Keeps one sample for each second that the rider moves or pedals. */
export class RideRecorder {
  readonly samples: RideSample[] = [];

  /** Call as often as you like. */
  add(sample: RideSample): void {
    const timeS = Math.floor(sample.timeS);
    if (timeS <= (this.samples.at(-1)?.timeS ?? 0)) return;
    if (sample.speedMps <= 0 && !sample.powerW) return;
    this.samples.push({ ...sample, timeS });
  }
}

/** Needs at least one sample. */
export function summaryOf(samples: readonly RideSample[]): RideSummary {
  const summary: RideSummary = { startS: samples[0]!.timeS, endS: samples.at(-1)!.timeS, movingS: 0, distanceM: samples.at(-1)!.distanceM, climbM: 0, descentM: 0, average: {}, highest: {} };
  samples.forEach((sample, i) => {
    const before = samples[i - 1];
    if (!before) return;
    const stepS = sample.timeS - before.timeS;
    if (stepS <= LONGEST_STEP_S) {
      summary.movingS += stepS;
      if (sample.powerW !== undefined) summary.workJ = (summary.workJ ?? 0) + sample.powerW * stepS;
    }
    const up = sample.heightM - before.heightM;
    if (Math.abs(up) > LARGEST_HEIGHT_STEP_M * Math.min(stepS, LONGEST_STEP_S)) return;
    if (up > 0) summary.climbM += up;
    else summary.descentM -= up;
  });
  for (const kind of MEASURED) {
    const values = samples.flatMap((sample) => sample[kind] ?? []);
    if (values.length === 0) continue;
    summary.average[kind] = values.reduce((a, b) => a + b) / values.length;
    summary.highest[kind] = values.reduce((a, b) => Math.max(a, b));
  }
  // Every second counts, also those in which nothing moved the bike forward yet.
  if (summary.movingS > 0) summary.average.speedMps = summary.distanceM / summary.movingS;
  return summary;
}

/** A ride that is kept, with the file that other apps can read. */
export interface SavedRide {
  id: string;
  routeName: string;
  workoutName?: string | undefined;
  /** Ridden with the pretend rider, to look around. */
  isPretend: boolean;
  summary: RideSummary;
  /** In the FIT format. */
  fit: Uint8Array<ArrayBuffer>;
}

export function isSavedRide(value: unknown): value is SavedRide {
  const ride = value as Partial<SavedRide> | null | undefined;
  return typeof ride?.id === "string" && typeof ride.routeName === "string" && ride.fit instanceof Uint8Array
    && [ride.summary?.startS, ride.summary?.movingS, ride.summary?.distanceM, ride.summary?.climbM].every(Number.isFinite)
    && typeof ride.summary?.average === "object" && typeof ride.summary.highest === "object";
}
