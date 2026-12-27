// SPDX-License-Identifier: AGPL-3.0-or-later

/** What a rider can choose: showers that come and go, or always the same weather. */
export const WEATHERS = ["changes", "dry", "rain", "snow"] as const;
export type WeatherChoice = (typeof WEATHERS)[number];
export const isWeather = (value: unknown): value is WeatherChoice => (WEATHERS as readonly unknown[]).includes(value);

/** All from 0 to 1. */
export interface Weather {
  clouds: number;
  /** How hard it rains or snows. */
  falling: number;
  /** How wet the road is, and how much snow lies where it is cold. */
  wet: number;
  white: number;
}

const SLOT_MIN = 22;
const CHANCE = 0.65; // that a slot has a shower
const [FROM_MIN, FROM_MORE_MIN] = [6, 8]; // after the start of its slot: every ride starts dry
const [LASTS_MIN, LASTS_MORE_MIN] = [4, 5];

/** The same ride (`seed`) always has the same showers. `elapsedS` is the time that the rider was riding, without pauses. */
export function weatherAt(choice: WeatherChoice, seed: number, elapsedS: number): Weather {
  if (choice === "dry") return { clouds: 0, falling: 0, wet: 0, white: 0 };
  if (choice !== "changes") return { clouds: 1, falling: 1, wet: 1, white: 1 };
  const minute = elapsedS / 60;
  const slot = Math.floor(minute / SLOT_MIN);
  // The road can still be wet from the shower before.
  const showers = [slot - 1, slot].flatMap((each) => showerIn(each, seed));
  /** Goes from 0 to 1 and back, at minutes that count from the start and from the end of a shower. */
  const during = (up: readonly [number, number], down: readonly [number, number]) =>
    Math.max(0, ...showers.map(({ from, to }) => Math.min(part(minute, from + up[0], from + up[1]), 1 - part(minute, to + down[0], to + down[1]))));
  return { clouds: during([-3, 0], [0, 3]), falling: during([0, 1.5], [-1, 0.5]), wet: during([0.3, 2], [0.5, 4.5]), white: during([0.5, 4], [1, 7]) };
}

function showerIn(slot: number, seed: number): { from: number; to: number }[] {
  const some = (n: number) => { const x = Math.sin(seed * 12.9898 + slot * 78.233 + n * 37.719) * 43758.5453; return x - Math.floor(x); };
  if (slot < 0 || some(1) > CHANCE) return [];
  const from = slot * SLOT_MIN + FROM_MIN + FROM_MORE_MIN * some(2);
  return [{ from, to: from + LASTS_MIN + LASTS_MORE_MIN * some(3) }];
}

const part = (value: number, from: number, to: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
