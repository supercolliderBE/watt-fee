// SPDX-License-Identifier: AGPL-3.0-or-later

const MAX_AGE_MS = 3000;

/** Remembers a live value, and shows a dash when it is missing or too old. */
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

  show(now: number): string {
    if (this.value === undefined || now - this.timestamp > MAX_AGE_MS) return "–";
    return String(Math.round(this.value));
  }
}
