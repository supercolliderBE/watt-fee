// SPDX-License-Identifier: AGPL-3.0-or-later

const MAX_SILENCE_MS = 3000;
const MAX_DIFFERENCE = 0.3;

/**
 * Notices that a strap was taken off. Some straps then repeat the last heart rate for minutes,
 * but the times between heartbeats that they send with it freeze, become 0 or stop matching it.
 */
export class HeartbeatCheck {
  private previous = "";
  /** Absent until a real heartbeat was seen, so a strap that never sends usable times is trusted. */
  private lastBeatAt: number | undefined;

  /** True if the heart rate can be believed. */
  accept(bpm: number, intervalsMs: number[] | undefined, now: number): boolean {
    if (!intervalsMs) return true;
    const current = intervalsMs.join();
    const expected = 60_000 / bpm;
    const matches = intervalsMs.some((ms) => Math.abs(ms / expected - 1) <= MAX_DIFFERENCE);
    if (matches && current !== this.previous) this.lastBeatAt = now;
    this.previous = current;
    return this.lastBeatAt === undefined || now - this.lastBeatAt <= MAX_SILENCE_MS;
  }
}
