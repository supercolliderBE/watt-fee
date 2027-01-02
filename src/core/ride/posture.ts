// SPDX-License-Identifier: AGPL-3.0-or-later

/** How a rider sits or stands on the bike. */
export type Posture = "stopped" | "seated" | "climbing" | "sprinting" | "tucked" | "cornering";

const SPRINT_OF_FTP = 1.5;
const SPRINT_W_PER_KG = 5; // for riders whose FTP is not known
const [SPRINT_AFTER_S, SPRINT_ENDS_S] = [0.6, 1.2];
const SPRINT_ENDS_AT = 0.8; // of the power that started it, so that the rider does not go up and down all the time
const SPRINT_RPM = 50;
const STEEP_PERCENT = 6;
const [STAND_S, STAND_EVERY_S] = [8, 26];
const [TUCK_MPS, TUCK_PERCENT] = [11.5, -2];
const STOPPED_MPS = 0.3;
const CORNER_MPS = 7.5; // 27 km/h: slower than this, a rider stays on the saddle in a bend
const CORNER_ENDS_S = 0.5; // so that nobody sits down between two bends

/** From this power on it is a sprint. */
export const sprintPower = (riderKg: number, ftpW?: number): number => (ftpW ? SPRINT_OF_FTP * ftpW : SPRINT_W_PER_KG * riderKg);

/** Decides when a rider stands up, sprints, or makes themselves small. It is only for looks. */
export class PostureChoice {
  private sprintW: number;
  private isSprinting = false;
  /** How long the power has been on the other side of the limit. */
  private changingS = 0;
  private steepS = 0;
  private cornerS = 0;

  constructor(sprintW: number) {
    this.sprintW = sprintW;
  }

  /** `isLeaning`: in a sharp bend nobody stands up. A fast one is taken low, and just off the saddle. */
  next(now: { speedMps: number; powerW: number; cadenceRpm: number; gradientPercent: number; isLeaning: boolean }, elapsedS: number): Posture {
    const { speedMps, powerW, cadenceRpm, gradientPercent, isLeaning } = now;
    const pedals = cadenceRpm > 0;
    const isHard = cadenceRpm >= SPRINT_RPM && powerW >= this.sprintW * (this.isSprinting ? SPRINT_ENDS_AT : 1);
    this.changingS = isHard === this.isSprinting ? 0 : this.changingS + elapsedS;
    if (this.changingS >= (this.isSprinting ? SPRINT_ENDS_S : SPRINT_AFTER_S)) [this.isSprinting, this.changingS] = [isHard, 0];
    if (!pedals) this.isSprinting = false;
    // On a steep climb the rider stands up now and then.
    this.steepS = pedals && gradientPercent >= STEEP_PERCENT ? this.steepS + elapsedS : 0;

    if (!pedals && speedMps < STOPPED_MPS) return "stopped";
    this.cornerS = isLeaning && speedMps > CORNER_MPS ? CORNER_ENDS_S : Math.max(0, this.cornerS - elapsedS);
    if (this.cornerS > 0) return "cornering";
    if (!pedals && speedMps > TUCK_MPS && gradientPercent < TUCK_PERCENT) return "tucked";
    if (isLeaning) return "seated";
    if (this.isSprinting) return "sprinting";
    return this.steepS % STAND_EVERY_S > STAND_EVERY_S - STAND_S ? "climbing" : "seated";
  }
}
