// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";

/** A painted line along the road. Without `dashM`, it is not broken. */
export interface Line { color: Color; dashM?: number; gapM?: number }

/** `flat`: a white post, wide seen from the road. `round`: a thin round one. `metal`: a bare strip with a round reflector. `snow`: a high pole that still shows when there is deep snow. */
export type PostKind = "flat" | "round" | "metal" | "snow";

/** What the road itself looks like in a country. Near and far are the sides as a rider there sees them: near is the side on which people ride. */
export interface RoadStyle {
  /** In the middle: nothing, one line, or two beside each other. */
  middle: Line | undefined;
  isDouble: boolean;
  edge: Line | undefined;
  /** Posts beside the road, with the colours of their reflectors. */
  posts: { kind: PostKind; hasBand: boolean; near: number; far: number } | undefined;
}

const [WHITE, YELLOW] = [new Color(0xe9e9e4), new Color(0xe2a51f)];
const [CLEAR, RED, AMBER] = [0xf2f5f7, 0xd0201a, 0xf0a014];
const broken = (color: Color, dashM: number, gapM: number): Line => ({ color, dashM, gapM });
const band = (near = CLEAR, far = CLEAR): RoadStyle["posts"] => ({ kind: "flat", hasBand: true, near, far });
const plain = (near: number, far: number, kind: PostKind = "flat"): RoadStyle["posts"] => ({ kind, hasBand: false, near, far });

const USUAL: RoadStyle = { middle: broken(WHITE, 3, 6), isDouble: false, edge: { color: WHITE }, posts: band() };
const AMERICAN: Partial<RoadStyle> = { middle: { color: YELLOW }, isDouble: true, posts: plain(CLEAR, AMBER, "metal") };
const NORWEGIAN: Partial<RoadStyle> = { middle: broken(YELLOW, 3, 9), posts: plain(CLEAR, CLEAR, "snow") };
const OWN: Record<string, Partial<RoadStyle>> = {
  Austria: { posts: band(RED, CLEAR) },
  Belgium: { middle: broken(WHITE, 2.5, 10), posts: band(AMBER, CLEAR) },
  Denmark: { middle: broken(WHITE, 5, 10), posts: band(AMBER, CLEAR) },
  Finland: { middle: broken(WHITE, 3, 9) },
  France: { middle: broken(WHITE, 3, 10), edge: broken(WHITE, 3, 3.5), posts: plain(CLEAR, CLEAR, "round") },
  Germany: { middle: broken(WHITE, 4, 8) },
  Italy: { middle: broken(WHITE, 3, 4.5), posts: band(RED, CLEAR) },
  // Most country roads only have their edges painted, so that they look narrow and people drive slowly.
  Netherlands: { middle: undefined, edge: broken(WHITE, 3, 1), posts: band(RED, CLEAR) },
  Norway: NORWEGIAN, Svalbard: NORWEGIAN,
  Slovenia: { posts: band(RED, CLEAR) }, Croatia: { posts: band(RED, CLEAR) },
  Spain: { posts: band(AMBER, CLEAR) },
  Sweden: { middle: broken(WHITE, 3, 9), edge: broken(WHITE, 1, 2) },
  "United Kingdom": { posts: plain(RED, CLEAR) },
  Ireland: { edge: broken(YELLOW, 2, 2), posts: plain(AMBER, CLEAR) },
  "United States": AMERICAN, Canada: AMERICAN,
  Mexico: { middle: { color: YELLOW } }, Brazil: { middle: broken(YELLOW, 4, 8) },
  Colombia: { middle: { color: YELLOW }, isDouble: true, posts: plain(AMBER, CLEAR, "round") },
  // On mountain roads, a line that nobody may cross to overtake.
  Japan: { middle: { color: YELLOW }, posts: plain(AMBER, CLEAR, "round") },
  Australia: { middle: broken(WHITE, 3, 9), posts: plain(RED, CLEAR) },
  "New Zealand": { middle: broken(WHITE, 3, 7), posts: plain(AMBER, CLEAR) },
  "South Africa": { edge: { color: YELLOW }, posts: plain(RED, CLEAR) },
  Antarctica: { middle: undefined, edge: undefined, posts: undefined }, // only ice and gravel
};

export const roadStyleOf = (country: string | undefined): RoadStyle => ({ ...USUAL, ...OWN[country ?? ""] });
