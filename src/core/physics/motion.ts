// SPDX-License-Identifier: AGPL-3.0-or-later
import { ROLLING_RESISTANCE } from "../route/surface.ts";

const GRAVITY = 9.80665; // m/s²
const AIR_DENSITY = 1.225; // kg/m³, at sea level and 15 °C
const DRAG_AREA = 0.32; // m², CdA with the hands on the brake hoods
const DRIVETRAIN_EFFICIENCY = 0.97;
const STEP_S = 0.01;

/** Turns the rider's power into speed and distance. There is no wind. Whoever uses this does the braking. */
export class Motion {
  speedMps = 0;
  distanceM = 0;
  private massKg: number;
  /** Time that was too short for a whole step, kept for the next call. */
  private leftOverS = 0;

  /** `massKg` is the rider and the bike together. */
  constructor(massKg: number) {
    this.massKg = massKg;
  }

  /**
   * Moves on by the time that really passed. It is cut into equal small steps, so it does not
   * matter whether this is called often or rarely.
   */
  advance(elapsedS: number, powerW: number, gradientPercent: number, rollingResistance = ROLLING_RESISTANCE.tarmac): void {
    this.leftOverS += elapsedS;
    const steps = Math.floor(this.leftOverS / STEP_S + 1e-9);
    this.leftOverS = Math.max(0, this.leftOverS - steps * STEP_S);
    for (let i = 0; i < steps; i++) this.step(powerW, gradientPercent, rollingResistance);
  }

  private step(powerW: number, gradientPercent: number, rollingResistance: number): void {
    const slope = Math.atan(gradientPercent / 100);
    const weightN = this.massKg * GRAVITY;
    const resistanceN = weightN * (Math.sin(slope) + rollingResistance * Math.cos(slope))
      + 0.5 * AIR_DENSITY * DRAG_AREA * this.speedMps ** 2;
    // The road can slow the rider down to a stop, but not push them backwards.
    const withoutPower = Math.max(0, this.speedMps - (resistanceN / this.massKg) * STEP_S);
    // Power adds energy. Using energy instead of force also works from a standstill.
    const addedJ = Math.max(0, powerW) * DRIVETRAIN_EFFICIENCY * STEP_S;
    const speedMps = Math.sqrt(withoutPower ** 2 + (2 * addedJ) / this.massKg);
    this.distanceM += ((this.speedMps + speedMps) / 2) * STEP_S;
    this.speedMps = speedMps;
  }
}
