// SPDX-License-Identifier: AGPL-3.0-or-later

const STANDSTILL_MS = 3000;
const HIGHEST_PLAUSIBLE_RPM = 200;
const LARGEST_JUMP_RPM = 40;
const READINGS_TO_BELIEVE_A_JUMP = 3;

/** Works out cadence from a count of crank revolutions, or in the same way how fast a wheel turns. */
export class CrankCadence {
  private last: { revolutions: number; time: number } | undefined;
  private changedAt = 0;
  private rpm: number | undefined;

  /** Call it for every message, also without crank data, so that stopping is noticed. */
  update(crank: { revolutions: number; time: number } | undefined, now: number): number | undefined {
    if (crank && !this.last) {
      this.last = crank;
      this.changedAt = now;
    }
    if (!this.last) return undefined;
    const stopped = now - this.changedAt > STANDSTILL_MS;

    if (crank && crank.revolutions !== this.last.revolutions) {
      const revolutions = (crank.revolutions - this.last.revolutions) & 0xffff;
      const time = (crank.time - this.last.time) & 0xffff;
      // The first revolution after a stop includes the stop, so it gives no useful cadence.
      if (!stopped && time > 0) this.rpm = (revolutions * 60 * 1024) / time;
      this.last = crank;
      this.changedAt = now;
    } else if (stopped) {
      this.rpm = 0;
    }
    return this.rpm;
  }
}

/** Leaves out impossible values and sudden jumps, unless a jump lasts. Starting and stopping are not jumps. */
export class CadenceFilter {
  private last = 0;
  private jumps = 0;

  accept(rpm: number | undefined): number | undefined {
    if (rpm === undefined || rpm > HIGHEST_PLAUSIBLE_RPM) return undefined;
    const isJump = this.last > 0 && rpm > 0 && Math.abs(rpm - this.last) > LARGEST_JUMP_RPM;
    if (isJump && ++this.jumps < READINGS_TO_BELIEVE_A_JUMP) return undefined;
    this.jumps = 0;
    this.last = rpm;
    return rpm;
  }
}
