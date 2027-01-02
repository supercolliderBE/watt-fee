// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Surface } from "../route/surface.ts";

export const DEFAULT_VOLUME = 0.6;

export type Bell = "church" | "temple";

/** What there is to hear at a place, whatever the rider does. Amounts go from 0 to 1. */
export interface PlaceSounds {
  birds: number;
  /** How near the bells of a church or a temple are, and which of the two. */
  bells: number;
  bell: Bell | undefined;
  /** By day. */
  cicadas: number;
  /** At night. */
  crickets: number;
  cowbells: number;
}
export const SILENCE: PlaceSounds = { birds: 0, bells: 0, bell: undefined, cicadas: 0, crickets: 0, cowbells: 0 };

/** What there is to hear at a moment of a ride. Amounts go from 0 to 1. */
export interface RideSounds extends PlaceSounds {
  tarmac: number;
  /** The same tyres on a rough road. Only one of the three is heard at a time. */
  cobbles: number;
  gravel: number;
  wind: number;
  /** How often the wheel turns while the rider does not pedal, in turns per second. 0 while they pedal. */
  freewheelTurns: number;
  rain: number;
}

const WHEEL_M = 2.1; // around the wheel
const STILL_MPS = 0.3;
const [LOUDEST_TYRES_MPS, QUIET_WIND_MPS, LOUDEST_WIND_MPS] = [16, 5, 20];

const between = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Works out what a ride sounds like. `awake` is 1 by day and 0 at night, and `falling` is how much rain or snow there is. */
export function rideSounds({ speedMps, powerW, cadenceRpm, place, awake = 1, falling = 0, rain = 0, surface }: { speedMps: number; powerW: number | undefined; cadenceRpm: number | undefined; place: PlaceSounds; awake?: number; falling?: number; rain?: number; surface: Surface }): RideSounds {
  const dry = 1 - falling;
  const moves = speedMps > STILL_MPS;
  const pedals = cadenceRpm === undefined ? (powerW ?? 0) > 0 : cadenceRpm > 0;
  const tyres = moves ? between(0, LOUDEST_TYRES_MPS, speedMps) : 0;
  return {
    tarmac: surface === "tarmac" ? tyres : 0,
    cobbles: surface === "cobbles" ? tyres : 0,
    gravel: surface === "gravel" ? tyres : 0,
    wind: between(QUIET_WIND_MPS, LOUDEST_WIND_MPS, speedMps) ** 2,
    freewheelTurns: moves && !pedals ? speedMps / WHEEL_M : 0,
    bells: place.bells,
    bell: place.bell,
    birds: place.birds * awake * dry,
    cicadas: place.cicadas * awake * dry,
    crickets: place.crickets * (1 - awake) * dry,
    cowbells: place.cowbells * awake,
    rain,
  };
}
