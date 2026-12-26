// SPDX-License-Identifier: AGPL-3.0-or-later

const BEATS = 8;
const MUST_AGREE = 7;
const MAX_DIFFERENCE = 0.25;
const MAX_SILENCE_MS = 3000;
const SHORTEST_MS = 240; // 250 bpm
const LONGEST_MS = 2000; // 30 bpm

/**
 * Heart rate from the times between heartbeats, if the strap sends them.
 *
 * A strap's own number can be wrong for minutes: some repeat the last one after they are taken
 * off, or keep a disturbed one after they are moved. The heartbeats show this at once: they
 * stop, or they no longer agree with each other.
 */
export class HeartRate {
  private beats: number[] = [];
  private previous = "";
  /** Absent until a usable heartbeat was seen. Until then, the strap's own number is used. */
  private lastBeatAt: number | undefined;

  /** Returns undefined if there is no heart rate that can be believed. */
  update(strapBpm: number | undefined, intervalsMs: number[] | undefined, now: number): number | undefined {
    // Many straps repeat the last beat until there is a new one, so the same data is not a new beat.
    const current = intervalsMs?.join() ?? "";
    if (intervalsMs && current !== this.previous) {
      const usable = intervalsMs.filter((ms) => ms >= SHORTEST_MS && ms <= LONGEST_MS);
      if (usable.length > 0) this.lastBeatAt = now;
      this.beats = [...this.beats, ...usable].slice(-BEATS);
    }
    if (intervalsMs) this.previous = current;

    if (this.lastBeatAt === undefined) return strapBpm;
    if (strapBpm === undefined || now - this.lastBeatAt > MAX_SILENCE_MS) this.beats = [];
    if (this.beats.length < MUST_AGREE) return undefined;
    const sorted = [...this.beats].sort((a, b) => a - b);
    const half = sorted.length / 2;
    const middle = (sorted[Math.ceil(half) - 1]! + sorted[Math.floor(half)]!) / 2;
    const agreeing = sorted.filter((ms) => Math.abs(ms / middle - 1) <= MAX_DIFFERENCE).length;
    return agreeing >= MUST_AGREE ? Math.round(60_000 / middle) : undefined;
  }
}
