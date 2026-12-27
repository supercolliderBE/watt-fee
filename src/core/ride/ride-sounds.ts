// SPDX-License-Identifier: AGPL-3.0-or-later

export const DEFAULT_VOLUME = 0.6;

/** What there is to hear at a moment of a ride. Amounts go from 0 to 1. */
export interface RideSounds {
  tyres: number;
  wind: number;
  /** How often the wheel turns while the rider does not pedal, in turns per second. 0 while they pedal. */
  freewheelTurns: number;
  birds: number;
  /** True only at the moment that the gear changes. */
  changesGear: boolean;
}

const WHEEL_M = 2.1; // around the wheel
const STILL_MPS = 0.3;
const [LOUDEST_TYRES_MPS, QUIET_WIND_MPS, LOUDEST_WIND_MPS] = [16, 5, 20];
const USUAL_RPM = 85; // if the cadence is not known

// The metres that the bike goes in one turn of the pedals, from the lightest gear to the heaviest.
const [LIGHTEST_M, HEAVIEST_M, GEARS] = [1.7, 10.5, 20];
const STEP = Math.log(HEAVIEST_M / LIGHTEST_M) / (GEARS - 1);
const CHANGE_AT = 1; // step. If it were less, a small wobble in the speed would make it go up and down all the time
const [CHANGE_AFTER_S, CHANGE_EVERY_S] = [0.4, 1.5];

const between = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Works out what a ride sounds like. The gear is a guess: the one that fits the speed and the cadence. */
export class RideSoundChoice {
  private gear: number | undefined;
  /** How long another gear would have been better. */
  private wrongS = 0;
  private sinceChangeS = 0;

  next(now: { speedMps: number; powerW: number | undefined; cadenceRpm: number | undefined; birds: number }, elapsedS: number): RideSounds {
    const { speedMps, powerW, cadenceRpm, birds } = now;
    const moves = speedMps > STILL_MPS;
    const pedals = cadenceRpm === undefined ? (powerW ?? 0) > 0 : cadenceRpm > 0;
    return {
      tyres: moves ? between(0, LOUDEST_TYRES_MPS, speedMps) : 0,
      wind: between(QUIET_WIND_MPS, LOUDEST_WIND_MPS, speedMps) ** 2,
      freewheelTurns: moves && !pedals ? speedMps / WHEEL_M : 0,
      birds,
      changesGear: moves && pedals && this.changesGear((speedMps * 60) / (cadenceRpm ?? USUAL_RPM), elapsedS),
    };
  }

  private changesGear(metresPerTurn: number, elapsedS: number): boolean {
    const exact = Math.min(GEARS - 1, Math.max(0, Math.log(metresPerTurn / LIGHTEST_M) / STEP));
    this.gear ??= Math.round(exact);
    this.sinceChangeS += elapsedS;
    this.wrongS = Math.abs(exact - this.gear) > CHANGE_AT ? this.wrongS + elapsedS : 0;
    if (this.wrongS < CHANGE_AFTER_S || this.sinceChangeS < CHANGE_EVERY_S) return false;
    this.gear = Math.round(exact);
    [this.wrongS, this.sinceChangeS] = [0, 0];
    return true;
  }
}
