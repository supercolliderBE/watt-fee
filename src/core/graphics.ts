// SPDX-License-Identifier: AGPL-3.0-or-later

/** How much is drawn. It changes nothing about the ride itself. From light to heavy work for the computer. */
export const GRAPHICS = ["simple", "normal", "beautiful"] as const;
export type Graphics = (typeof GRAPHICS)[number];
export const isGraphics = (value: unknown): value is Graphics => (GRAPHICS as readonly unknown[]).includes(value);

export type GraphicsChoice = "automatic" | Graphics;
export const GRAPHICS_CHOICES: readonly GraphicsChoice[] = ["automatic", ...GRAPHICS];

const SLOW_MS = 22; // for one picture: fewer than 45 in a second
const SETTLE_MS = 1500; // after a change, the first pictures take longer
const LOOK_MS = 2000;
const LOOKS = 2; // that must agree before anything changes
const NOT_DRAWN_MS = 500; // a longer gap is a hidden window, and not a slow computer

/**
 * Finds the best level that runs smoothly, from the time between pictures. A screen never shows more than its own
 * number of pictures in a second, so that there is room for more can only be found out by trying. That happens while
 * the rider stands still, and a level that was too slow is not tried again until the game is opened again.
 */
export class GraphicsGuide {
  level: Graphics;
  private highest = GRAPHICS.length - 1;
  private settledMs = 0;
  private times: number[] = [];
  private passedMs = 0;
  private slow = 0;
  private smooth = 0;

  constructor(level: Graphics = "normal") {
    this.level = level;
  }

  /** For each picture: the time since the one before. Returns true if the level has changed. */
  add(pictureMs: number, standsStill: boolean): boolean {
    if (pictureMs > NOT_DRAWN_MS) {
      this.startAgain();
      return false;
    }
    if (this.settledMs < SETTLE_MS) {
      this.settledMs += pictureMs;
      return false;
    }
    this.times.push(pictureMs);
    this.passedMs += pictureMs;
    if (this.passedMs < LOOK_MS) return false;
    // The middle one: a single hiccup, when a new piece of the world is made, does not count.
    const isSlow = this.times.sort((a, b) => a - b)[Math.floor(this.times.length / 2)]! > SLOW_MS;
    this.times = [];
    this.passedMs = 0;
    this.slow = isSlow ? this.slow + 1 : 0;
    this.smooth = isSlow ? 0 : this.smooth + 1;
    const now = GRAPHICS.indexOf(this.level);
    if (this.slow >= LOOKS && now > 0) {
      this.highest = now - 1;
      return this.goTo(now - 1);
    }
    return this.smooth >= LOOKS && standsStill && now < this.highest && this.goTo(now + 1);
  }

  private goTo(index: number): true {
    this.level = GRAPHICS[index]!;
    this.startAgain();
    return true;
  }

  private startAgain(): void {
    this.settledMs = this.passedMs = this.slow = this.smooth = 0;
    this.times = [];
  }
}
