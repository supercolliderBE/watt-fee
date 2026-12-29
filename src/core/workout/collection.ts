// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Trophy } from "../ride/prize.ts";
import { FTP_TESTS } from "./ftp-test.ts";
import { durationOf, type Workout, type WorkoutStep } from "./workout.ts";

/** How much time and how many hard efforts a collection asks. FTP already makes the watts right for each rider. */
export const LEVELS = { easy: "Easy", medium: "Medium", advanced: "Advanced" };
export type Level = keyof typeof LEVELS;

export interface TrainingRide {
  id: string;
  name: string;
  /** What it is for, in a sentence or two. */
  about: string;
  /** Absent for an FTP test, because the rider chooses which one. */
  workout?: Workout;
}

/** Training programs that belong together, week by week. */
export interface TrainingCollection {
  id: string;
  name: string;
  level: Level;
  /** For who does all of it. */
  trophy: Trophy;
  about: string;
  weeks: { name: string; rides: TrainingRide[] }[];
}

// The parts of a ride. Power is a part of the rider's FTP, and time is in minutes.
export const hold = (minutes: number, power: number, cadenceRpm?: number): WorkoutStep => ({ durationS: Math.round(minutes * 60), power: { from: power, to: power }, ...(cadenceRpm && { cadenceRpm }) });
export const slope = (minutes: number, from: number, to: number): WorkoutStep => ({ durationS: Math.round(minutes * 60), power: { from, to } });
export const times = (count: number, ...steps: WorkoutStep[]): WorkoutStep[] => Array.from({ length: count }, () => steps).flat();

const COOL_DOWN = slope(5, 0.55, 0.4);
const HARD_WARM_UP = [slope(6, 0.45, 0.7), ...times(3, hold(0.5, 0.95), hold(0.5, 0.5)), hold(2, 0.55)];

interface Plan {
  name: string;
  about: string;
  /** What the rider reads at the start. */
  start: string;
  steps: WorkoutStep[];
}
/** A ride with efforts in it. */
export const hard = (name: string, about: string, start: string, ...steps: WorkoutStep[]): Plan => ({ name, about, start, steps: [...HARD_WARM_UP, ...steps, COOL_DOWN] });
/** A ride to recover, or for calm hours. */
export const calm = (name: string, about: string, start: string, ...steps: WorkoutStep[]): Plan => ({ name, about, start, steps: [slope(5, 0.45, 0.6), ...steps, COOL_DOWN] });
/** For little time: the shortest warm-up that still prepares for efforts. */
export const quick = (name: string, about: string, start: string, ...steps: WorkoutStep[]): Plan => ({ name, about, start, steps: [slope(4, 0.5, 0.75), hold(1, 0.95), hold(1, 0.5), ...steps, COOL_DOWN] });
export const ftpTest = (about: string) => ({ name: "FTP test", about });

/** Gives every ride an id, which must never change: what a rider has done is saved with it. So never change the order of rides. */
export function collection(facts: Omit<TrainingCollection, "weeks">, weeks: { name: string; rides: (Plan | ReturnType<typeof ftpTest>)[] }[]): TrainingCollection {
  return {
    ...facts,
    weeks: weeks.map(({ name, rides }, week) => ({
      name,
      rides: rides.map((ride, index) => {
        const id = `${facts.id}-${week + 1}-${index + 1}`;
        if (!("steps" in ride)) return { id, ...ride };
        const { steps, start } = ride;
        const cues = [{ atS: 5, text: start }, { atS: durationOf({ steps }) - COOL_DOWN.durationS, text: "Done! Spin easy now" }];
        return { id, name: ride.name, about: ride.about, workout: { id, name: ride.name, steps, cues } };
      }),
    })),
  };
}

export const ridesOf = ({ weeks }: TrainingCollection): TrainingRide[] => weeks.flatMap(({ rides }) => rides);

/** What a rider completes with a ride that they had not done before: only the ride, the last one of its week, or the last one of all. `done` is from before. */
export function completes({ collection: of, ride }: { collection: TrainingCollection; ride: TrainingRide }, done: ReadonlySet<string>): { occasion: "ride" | "week" | "collection"; name: string } {
  const week = of.weeks.find(({ rides }) => rides.includes(ride))!;
  const isLastOf = (rides: TrainingRide[]) => !done.has(ride.id) && rides.every(({ id }) => id === ride.id || done.has(id));
  if (isLastOf(ridesOf(of))) return { occasion: "collection", name: of.name };
  return isLastOf(week.rides) ? { occasion: "week", name: week.name } : { occasion: "ride", name: ride.name };
}

/** The ride to do next. Undefined when all are done. */
export const nextRide = (of: TrainingCollection, done: ReadonlySet<string>): TrainingRide | undefined => ridesOf(of).find(({ id }) => !done.has(id));

/** Where a rider is in the training that they follow. */
export interface TrainingNow {
  collection: TrainingCollection;
  /** Of all rides. */
  done: number;
  count: number;
  /** What they did last, and when, in milliseconds since 1970. */
  last?: { ride: TrainingRide; atMs: number };
  /** Absent when all rides are done. `week` counts from 1. */
  next?: { ride: TrainingRide; week: number };
}

/** `chosenId` is the collection that the rider follows, or "" for none. If they never chose, it is the one they rode last, unless that is complete. `doneAt` tells when each ride was done. */
export function trainingNow(collections: TrainingCollection[], chosenId: string | undefined, doneAt: ReadonlyMap<string, number>): TrainingNow | undefined {
  const about = (of: TrainingCollection): TrainingNow => {
    const rides = ridesOf(of);
    const done = rides.flatMap((ride) => (doneAt.has(ride.id) ? [{ ride, atMs: doneAt.get(ride.id)! }] : []));
    const last = done.reduce<TrainingNow["last"]>((latest, one) => (latest && latest.atMs > one.atMs ? latest : one), undefined);
    const ride = rides.find(({ id }) => !doneAt.has(id));
    return { collection: of, done: done.length, count: rides.length, ...(last && { last }), ...(ride && { next: { ride, week: of.weeks.findIndex(({ rides }) => rides.includes(ride)) + 1 } }) };
  };
  const chosen = collections.find(({ id }) => id === chosenId);
  if (chosen || chosenId === "") return chosen && about(chosen);
  return collections.map(about).filter(({ last, next }) => last && next).sort((a, b) => b.last!.atMs - a.last!.atMs)[0];
}

/** Such as "yesterday", counted in days of the calendar. */
export function daysAgo(atMs: number, nowMs: number): string {
  const day = (ms: number) => {
    const date = new Date(ms);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  };
  const days = Math.max(0, day(nowMs) - day(atMs));
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/** An FTP test as a ride of a collection. Its id tells both. */
export const testFor = (ride: Pick<TrainingRide, "id">, test: Workout): Workout => ({ ...test, id: `${ride.id}:${test.id}` });

/** The ride of a collection that a program is, if it is one. */
export function findRide(collections: TrainingCollection[], workoutId: string): { collection: TrainingCollection; ride: TrainingRide } | undefined {
  const rideId = workoutId.split(":")[0];
  for (const of of collections) {
    const ride = ridesOf(of).find(({ id }) => id === rideId);
    if (ride) return { collection: of, ride };
  }
  return undefined;
}

/** The program with this id, if it comes with the game. */
export function findWorkout(collections: TrainingCollection[], workoutId: string | undefined): Workout | undefined {
  if (!workoutId) return undefined;
  const test = FTP_TESTS.find(({ id }) => id === workoutId.split(":").at(-1));
  if (test && test.id === workoutId) return test;
  const ride = findRide(collections, workoutId)?.ride;
  return ride?.workout ?? (ride && test && testFor(ride, test));
}
