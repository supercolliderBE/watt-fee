// SPDX-License-Identifier: AGPL-3.0-or-later

/** What a rider can choose: a day that passes while they ride, or always the same time. */
export const TIMES_OF_DAY = ["changes", "day", "sunset", "night"] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export const isTimeOfDay = (value: unknown): value is TimeOfDay => (TIMES_OF_DAY as readonly unknown[]).includes(value);

/** A whole day passes in an hour of riding. */
export const DAY_MIN = 60;
const FIXED_MIN = { day: 13, sunset: 28.6, night: 38 };
/** How high the sun is at some minutes of the ride, in degrees. A ride starts in the morning. */
const HEIGHTS = [[7.5, 52], [25, 10], [30, 0], [33, -7], [38, -14], [43, -7], [46.5, 0], [50, 10]] as const;
/** In which direction it is then, clockwise from the north: west at sunset, and east at sunrise. */
const DIRECTIONS = [[7.5, 180], [30, 270], [38, 360], [46.5, 450], [67.5, 540]] as const;

/** Where the sun is, in degrees. `up` is less than 0 when it is below the horizon, and `towards` is clockwise from the north. */
export interface Sun { up: number; towards: number }

/** `elapsedS` is the time that the rider was riding, without pauses. */
export function sunAt(time: TimeOfDay, elapsedS: number): Sun {
  const minute = time === "changes" ? (elapsedS / 60) % DAY_MIN : FIXED_MIN[time];
  const inDay = minute < DIRECTIONS[0][0] ? minute + DAY_MIN : minute;
  const next = DIRECTIONS.findIndex(([at]) => at > inDay);
  const [[fromMin, from], [toMin, to]] = [DIRECTIONS[next - 1]!, DIRECTIONS[next]!];
  return { up: heightAt(minute), towards: (from + ((to - from) * (inDay - fromMin)) / (toMin - fromMin)) % 360 };
}

/** From one place of the sun to another, with `part` from 0 to 1, for when the rider chooses another time. */
export function sunBetween(from: Sun, to: Sun, part: number): Sun {
  const turn = ((((to.towards - from.towards) % 360) + 540) % 360) - 180; // the short way round
  return { up: from.up + (to.up - from.up) * part, towards: from.towards + turn * part };
}

/** A smooth line through all heights, that goes round. */
function heightAt(minute: number): number {
  const count = HEIGHTS.length;
  const at = (i: number) => {
    const [min, up] = HEIGHTS[(i + count) % count]!;
    return { min: min + DAY_MIN * Math.floor(i / count), up };
  };
  const inDay = minute < HEIGHTS[0][0] ? minute + DAY_MIN : minute;
  let i = 0;
  while (at(i + 1).min <= inDay) i++;
  const [before, a, b, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const lengthMin = b.min - a.min;
  const t = (inDay - a.min) / lengthMin;
  // Level at the highest and lowest point.
  const slope = (from: typeof a, middle: typeof a, to: typeof a) =>
    ((middle.up - from.up) * (to.up - middle.up) <= 0 ? 0 : ((to.up - from.up) / (to.min - from.min)) * lengthMin);
  const [out, into] = [slope(before, a, b), slope(a, b, after)];
  return (2 * t ** 3 - 3 * t ** 2 + 1) * a.up + (t ** 3 - 2 * t ** 2 + t) * out + (3 * t ** 2 - 2 * t ** 3) * b.up + (t ** 3 - t ** 2) * into;
}

/** How many birds are awake, from 0 to 1. */
export const birdsAwake = ({ up }: Sun): number => Math.min(1, Math.max(0, (up + 5) / 6));
