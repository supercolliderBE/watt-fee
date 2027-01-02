// SPDX-License-Identifier: AGPL-3.0-or-later
import { LONGEST_STEP_S, type RideSample, type SavedRide } from "./ride-recorder.ts";

/** So long a power has to be held, in seconds. */
export const POWER_TIMES_S = [5, 60, 300, 1200] as const;
const AT_FINISH_M = 1; // distances in files are rounded

/** What can be compared between rides. */
export interface RideFacts {
  ride: SavedRide;
  /** The highest average power over each of POWER_TIMES_S. Undefined if the ride was shorter, or had no power meter. */
  bestW: (number | undefined)[];
  /** The riding time from the start of the route to its finish. */
  routeS?: number | undefined;
}

/** The highest average power over so many seconds without a stop. Coasting counts as 0 W. */
export function bestPower(samples: readonly RideSample[], lengthS: number): number | undefined {
  if (!samples.some(({ powerW }) => powerW !== undefined)) return undefined;
  let best: number | undefined;
  let sums = [0]; // of all seconds since the last stop
  samples.forEach(({ timeS, powerW = 0 }, i) => {
    const stepS = i === 0 ? 1 : timeS - samples[i - 1]!.timeS;
    if (stepS > LONGEST_STEP_S) sums = [0];
    for (let k = stepS > LONGEST_STEP_S ? 1 : stepS; k > 0; k--) sums.push(sums.at(-1)! + powerW);
    if (sums.length > lengthS) best = Math.max(best ?? 0, (sums.at(-1)! - sums.at(-1 - lengthS)!) / lengthS);
  });
  return best;
}

/** How long it took to ride a whole route, without the stops. Undefined if the rider did not get to the finish. */
export function routeTime(samples: readonly RideSample[], lengthM: number): number | undefined {
  let movingS = 0;
  for (const [i, { timeS, distanceM }] of samples.entries()) {
    const stepS = i === 0 ? 0 : timeS - samples[i - 1]!.timeS;
    if (stepS <= LONGEST_STEP_S) movingS += stepS;
    if (distanceM >= lengthM - AT_FINISH_M) return movingS;
  }
  return undefined;
}

export const factsOf = (ride: SavedRide, samples: readonly RideSample[], routeLengthM: number | undefined): RideFacts =>
  ({ ride, bestW: POWER_TIMES_S.map((lengthS) => bestPower(samples, lengthS)), routeS: routeLengthM === undefined ? undefined : routeTime(samples, routeLengthM) });

export interface Week { monday: Date; rides: number; distanceM: number; climbM: number; movingS: number }

/** The last weeks, this one first, also those without a ride. They begin on Monday, in the rider's own time. */
export function weeksOf(rides: readonly SavedRide[], now: Date, count: number): Week[] {
  const mondayOf = (date: Date, weeksBack = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7) - 7 * weeksBack);
  const weeks = Array.from({ length: count }, (_, i) => ({ monday: mondayOf(now, i), rides: 0, distanceM: 0, climbM: 0, movingS: 0 }));
  for (const { summary } of rides) {
    const start = mondayOf(new Date(summary.startS * 1000)).getTime();
    const week = weeks.find(({ monday }) => monday.getTime() === start);
    if (!week) continue;
    week.rides++;
    week.distanceM += summary.distanceM;
    week.climbM += summary.climbM;
    week.movingS += summary.movingS;
  }
  return weeks;
}

/** The one with the highest value. Of two equal ones, the first that was ridden. */
export function bestOf(facts: readonly RideFacts[], valueOf: (one: RideFacts) => number | undefined): { ride: SavedRide; value: number } | undefined {
  let best: { ride: SavedRide; value: number } | undefined;
  for (const one of facts.toSorted((a, b) => a.ride.summary.startS - b.ride.summary.startS)) {
    const value = valueOf(one);
    if (value !== undefined && (!best || value > best.value)) best = { ride: one.ride, value };
  }
  return best;
}

/** The best time on each route that was ridden to its finish, by name. */
export function bestTimes(facts: readonly RideFacts[]): { routeName: string; ride: SavedRide; timeS: number; times: number }[] {
  const names = [...new Set(facts.filter(({ routeS }) => routeS !== undefined).map(({ ride }) => ride.routeName))];
  return names.sort((a, b) => a.localeCompare(b)).map((routeName) => {
    const here = facts.filter(({ ride, routeS }) => ride.routeName === routeName && routeS !== undefined);
    const { ride, value } = bestOf(here, ({ routeS }) => -routeS!)!;
    return { routeName, ride, timeS: -value, times: here.length };
  });
}
