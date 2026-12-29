// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "../route/route.ts";

const SIDEWAYS_MPS2 = 3.8; // a good rider who does not race: a lean of about 21 degrees
const SLOWEST_MPS = 5; // also in the tightest hairpin
const BRAKES_MPS2 = 2;
const AROUND = 2; // samples: a bend is measured this far before and after a place

/** How fast a rider can go at each place: slow enough for the bend there, and to brake in time for those that follow. */
export class BendSpeed {
  private road: Road;
  /** The squares of speeds, because those change evenly while braking. */
  private there: number[];
  private back: number[];

  constructor(road: Road) {
    this.road = road;
    const { samples, isLoop, lengthM } = road;
    const count = samples.length;
    const spacingM = lengthM / (isLoop ? count : count - 1);
    const index = (i: number) => (isLoop ? (i + count) % count : Math.min(count - 1, Math.max(0, i)));
    const inBend = samples.map((_, i) => {
      const [from, to] = [index(i - AROUND), index(i + AROUND)];
      const turn = samples[to]!.heading - samples[from]!.heading;
      const awayM = (isLoop ? 2 * AROUND : to - from) * spacingM;
      return Math.max(SLOWEST_MPS ** 2, (SIDEWAYS_MPS2 * awayM) / Math.max(1e-6, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))));
    });
    /** From the last place to the first, as the rider meets them. On a loop twice, for the bends after the start. */
    const brakeFor = (step: 1 | -1) => {
      const squares = [...inBend];
      for (let n = 0; n < (isLoop ? 2 : 1) * count; n++) {
        const i = step === 1 ? count - 1 - (n % count) : n % count;
        if (!isLoop && index(i + step) === i) continue;
        squares[i] = Math.min(squares[i]!, squares[index(i + step)]! + 2 * BRAKES_MPS2 * spacingM);
      }
      return squares;
    };
    this.there = brakeFor(1);
    this.back = brakeFor(-1);
  }

  /** The highest speed at a distance from the start of the road. */
  at(distanceM: number, isBack: boolean): number {
    const squares = isBack ? this.back : this.there;
    const { isLoop, lengthM } = this.road;
    const exact = (distanceM / lengthM) * (isLoop ? squares.length : squares.length - 1);
    const i = Math.min(squares.length - 1, Math.max(0, Math.floor(exact)));
    const next = squares[isLoop ? (i + 1) % squares.length : Math.min(squares.length - 1, i + 1)]!;
    return Math.sqrt(squares[i]! + (next - squares[i]!) * Math.min(1, Math.max(0, exact - i)));
  }
}
