// SPDX-License-Identifier: AGPL-3.0-or-later
import type { TrainerReading } from "./trainer.ts";

export type ReleaseReason = "low-cadence" | "low-power" | "no-data";

const LOW_CADENCE_RPM = 40;
const LOW_CADENCE_MS = 3000;
const HIGHEST_PLAUSIBLE_RPM = 200;
const LOW_POWER_MS = 5000;
const NO_DATA_MS = 5000;

/**
 * Decides when target power must be released (SPEC.md 3.6). As a rider slows, the trainer
 * gets heavier to hold the power, until pedalling becomes impossible.
 */
export class PowerGuard {
  private lastDataAt: number;
  private lowCadenceSince: number | undefined;
  private lowPowerSince: number | undefined;

  constructor(now: number) {
    this.lastDataAt = now;
  }

  /** Give it every reading. Returns a reason if the load must be released. */
  check({ powerW, cadenceRpm, timestamp }: TrainerReading, targetW: number): ReleaseReason | undefined {
    if (powerW === undefined && cadenceRpm === undefined) return undefined;
    this.lastDataAt = timestamp;
    const powerIsLow = powerW !== undefined && powerW < targetW / 2;

    // Standing still while making power is a sensor fault, not a rider who stopped.
    const plausible = cadenceRpm !== undefined && cadenceRpm <= HIGHEST_PLAUSIBLE_RPM
      && !(cadenceRpm === 0 && powerW !== undefined && powerW > 0 && !powerIsLow);
    if (plausible) {
      this.lowPowerSince = undefined;
      this.lowCadenceSince = cadenceRpm < LOW_CADENCE_RPM ? this.lowCadenceSince ?? timestamp : undefined;
      if (this.lowCadenceSince !== undefined && timestamp - this.lowCadenceSince >= LOW_CADENCE_MS) return "low-cadence";
    } else if (powerW !== undefined) {
      this.lowPowerSince = powerIsLow ? this.lowPowerSince ?? timestamp : undefined;
      if (this.lowPowerSince !== undefined && timestamp - this.lowPowerSince >= LOW_POWER_MS) return "low-power";
    }
    return undefined;
  }

  /** Call this regularly, because missing data brings no readings. */
  checkData(now: number): ReleaseReason | undefined {
    return now - this.lastDataAt >= NO_DATA_MS ? "no-data" : undefined;
  }
}
