// SPDX-License-Identifier: AGPL-3.0-or-later

/** Where the camera is, seen from the rider. */
export interface SlopeView {
  behindM: number;
  /** Above the road where the rider is. */
  aboveM: number;
  /** How far it goes round the rider to the side, in radians. */
  aside: number;
  /** Which part of the climb or descent in front of the rider it looks along: 0 looks level, 1 along the road. */
  follows: number;
  /** How much it sees from top to bottom, in degrees. */
  wide: number;
}

const FLAT: SlopeView = { behindM: 3.2, aboveM: 2.15, aside: 0, follows: 0.3, wide: 66 };
/**
 * As on television: from further back and zoomed in, a climb stands up like a wall. It looks nearly level, so that the road goes
 * high up in the picture, and a little from the side, so that the bike points up.
 */
const UPHILL: SlopeView = { behindM: 6, aboveM: 1.75, aside: 0.2, follows: 0, wide: 43 };
/** High and wide, and looking down: the road falls away. */
const DOWNHILL: SlopeView = { behindM: 3, aboveM: 2.6, aside: 0, follows: 1, wide: 74 };
const [STEEP_UP, STEEP_DOWN] = [14, 10]; // percent: the view does not change any more beyond these

/** A slope is hard to see from right behind a rider, so the camera moves with it. */
export function slopeView(percent: number): SlopeView {
  const to = percent > 0 ? UPHILL : DOWNHILL;
  // Small slopes count for more, or a climb of 5 % would still look flat.
  const part = Math.min(1, Math.abs(percent) / (percent > 0 ? STEEP_UP : STEEP_DOWN)) ** 0.8;
  const mix = (key: keyof SlopeView) => FLAT[key] + (to[key] - FLAT[key]) * part;
  return { behindM: mix("behindM"), aboveM: mix("aboveM"), aside: mix("aside"), follows: mix("follows"), wide: mix("wide") };
}
