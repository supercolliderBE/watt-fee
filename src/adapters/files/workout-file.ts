// SPDX-License-Identifier: AGPL-3.0-or-later
import { isWorkout, WorkoutProblem, type Workout } from "../../core/workout/workout.ts";
import { readErg } from "./erg.ts";
import { isFit, readFitWorkout } from "./fit-workout.ts";
import { readZwo } from "./zwo.ts";

export const LARGEST_WORKOUT_BYTES = 2_000_000;

const MOST_CUES = 5000;

export type ReadWorkout = Omit<Workout, "id" | "name"> & { name: string | undefined };

/** Reads a training program in any format that the app knows. It looks at what is in the file, not at the file's name. */
export function readWorkoutFile(bytes: Uint8Array): ReadWorkout {
  const made = read(bytes);
  if (made.steps.length === 0) throw new WorkoutProblem("There are no steps in this training program.");
  if (made.cues.length > MOST_CUES || !isWorkout({ ...made, id: "", name: "" })) throw new WorkoutProblem("This training program is too long, or has impossible values in it.");
  return made;
}

function read(bytes: Uint8Array): ReadWorkout {
  if (isFit(bytes)) return readFitWorkout(bytes);
  const text = new TextDecoder().decode(bytes);
  if (/<workout_file[\s>]/i.test(text)) return readZwo(text);
  if (/\[COURSE HEADER\]/i.test(text)) return readErg(text);
  throw new WorkoutProblem("This is not a training program that the game knows. Download it again as ZWO, ERG, MRC or FIT.");
}
