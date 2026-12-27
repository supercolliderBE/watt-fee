// SPDX-License-Identifier: AGPL-3.0-or-later

const PERIOD_MS = 3000;

/** The average of the last 3 seconds, because power jumps too much to read. */
export class RecentAverage {
  private readings: { value: number; timestamp: number }[] = [];

  /** A reading without this value changes nothing. */
  update(value: number | undefined, timestamp: number): void {
    if (value === undefined) return;
    this.readings = this.readings.filter((reading) => timestamp - reading.timestamp < PERIOD_MS);
    this.readings.push({ value, timestamp });
  }

  clear(): void {
    this.readings = [];
  }

  /** Returns undefined if there was no reading in the last 3 seconds. */
  get(now: number): number | undefined {
    const recent = this.readings.filter(({ timestamp }) => now - timestamp < PERIOD_MS);
    return recent.length === 0 ? undefined : recent.reduce((sum, { value }) => sum + value, 0) / recent.length;
  }
}
