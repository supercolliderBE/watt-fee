// SPDX-License-Identifier: AGPL-3.0-or-later

/** Riding steadily, for most people. The rider says how much power this takes them. */
export const STEADY = { speedKmh: 30, cadenceRpm: 90 };
export const STEADY_POWER = { min: 50, max: 400, usual: 150 }; // W

const EXPONENT = 1.5; // rollers get heavier about evenly with speed, and trainers with a fan or fluid much faster
const HIGHEST_RATIO = 2;

/**
 * A guess of the power of a rider whose bike does not measure it. The speed of the wheel says most, because it
 * includes the gear. With only a cadence, a heavier gear cannot be noticed.
 */
export function estimatePower(steadyW: number, { speedKmh, cadenceRpm }: { speedKmh: number | undefined; cadenceRpm: number | undefined }): number | undefined {
  const ratio = speedKmh !== undefined ? speedKmh / STEADY.speedKmh : cadenceRpm !== undefined ? cadenceRpm / STEADY.cadenceRpm : undefined;
  return ratio === undefined ? undefined : steadyW * Math.min(HIGHEST_RATIO, ratio) ** EXPONENT;
}
