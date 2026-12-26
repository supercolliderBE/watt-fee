// SPDX-License-Identifier: AGPL-3.0-or-later

const BEATS = 8;
const MUST_AGREE = 7;
const MAX_BEAT_DIFFERENCE = 0.25;
const MAX_RATE_DIFFERENCE = 0.15;
const MAX_SILENCE_MS = 3000;
const SHORTEST_MS = 240; // 250 bpm
const LONGEST_MS = 2000; // 30 bpm

/**
 * Checks a strap's heart rate against the times between heartbeats, if it sends them.
 *
 * With poor contact, either can be wrong while the other is right: the strap's number can stay
 * the same for minutes after it is moved or taken off, and the times can contain false beats.
 * So the heart rate is only believed while the two agree.
 */
export class HeartRate {
  private beats: number[] = [];
  private previous = "";
  /** Absent until a usable heartbeat was seen. Until then, there is nothing to check against. */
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
    const agreeing = sorted.filter((ms) => Math.abs(ms / middle - 1) <= MAX_BEAT_DIFFERENCE).length;
    if (agreeing < MUST_AGREE || strapBpm === undefined) return undefined;
    return Math.abs(60_000 / middle / strapBpm - 1) <= MAX_RATE_DIFFERENCE ? strapBpm : undefined;
  }
}
