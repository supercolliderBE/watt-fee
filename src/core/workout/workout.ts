// SPDX-License-Identifier: AGPL-3.0-or-later

/** A part of a training program. */
export interface WorkoutStep {
  durationS: number;
  /** At the start and at the end of the step, as a part of the rider's FTP (0.9 is 90 %) or in watts. Absent if the rider is free, and then the road decides. */
  power?: { from: number; to: number; isWatts?: true };
  cadenceRpm?: number;
  /** Without power: the trainer feels like an almost flat road, and the rider sets the pace. */
  isSteady?: true;
}

export interface Workout {
  id: string;
  name: string;
  steps: WorkoutStep[];
  /** Texts for the rider, at a time since the start of the program. */
  cues: { atS: number; text: string }[];
}

/** Something about a file that the rider can understand and perhaps solve. */
export class WorkoutProblem extends Error {}

export const FTP_W = { min: 50, max: 600 };
export const LONGEST_WORKOUT_NAME = 60;
const LONGEST_S = 12 * 3600;
export const MOST_STEPS = 1000;
const HIGHEST_POWER = 10; // times FTP
const HIGHEST_W = 3000;

export const durationOf = ({ steps }: Pick<Workout, "steps">): number => steps.reduce((sum, { durationS }) => sum + durationS, 0);

const isNumber = (value: unknown, min: number, max: number): value is number => typeof value === "number" && value >= min && value <= max;

const isPower = (power: WorkoutStep["power"] | null) => {
  const highest = power?.isWatts ? HIGHEST_W : HIGHEST_POWER;
  return isNumber(power?.from, 0, highest) && isNumber(power.to, 0, highest);
};

/** Whether the app must know the rider's FTP for this program. */
export const needsFtp = ({ steps }: Workout): boolean => steps.some(({ power }) => power && !power.isWatts);

/** Whether this can be ridden. Used for files, and for what was saved earlier. */
export function isWorkout(value: unknown): value is Workout {
  const { id, name, steps, cues } = (value ?? {}) as Record<string, unknown>;
  return typeof id === "string" && typeof name === "string"
    && Array.isArray(steps) && steps.length > 0 && steps.length <= MOST_STEPS
    && steps.every((step: WorkoutStep | null) => step && isNumber(step.durationS, 1, LONGEST_S)
      && (step.power === undefined || isPower(step.power))
      && (step.cadenceRpm === undefined || isNumber(step.cadenceRpm, 1, 250)))
    && durationOf({ steps }) <= LONGEST_S
    && Array.isArray(cues) && cues.every((cue: Workout["cues"][number] | null) => cue && isNumber(cue.atS, 0, LONGEST_S) && typeof cue.text === "string");
}
