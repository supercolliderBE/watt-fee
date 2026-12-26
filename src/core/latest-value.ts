// SPDX-License-Identifier: AGPL-3.0-or-later

const MAX_AGE_MS = 3000;

/** Remembers a live value, until it is too old to be believed. */
export class LatestValue {
  private value: number | undefined;
  private timestamp = 0;

  /** A reading without this value changes nothing: it may arrive in the next message. */
  update(value: number | undefined, timestamp: number): void {
    if (value === undefined) return;
    this.value = value;
    this.timestamp = timestamp;
  }

  clear(): void {
    this.value = undefined;
  }

  get(now: number): number | undefined {
    return now - this.timestamp > MAX_AGE_MS ? undefined : this.value;
  }

  /** As text, with a dash if there is no value. */
  show(now: number): string {
    const value = this.get(now);
    return value === undefined ? "–" : String(Math.round(value));
  }
}
