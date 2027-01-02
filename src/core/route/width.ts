// SPDX-License-Identifier: AGPL-3.0-or-later
import { valuesAlong } from "./surface.ts";
import type { Way } from "./way.ts";

/** Where each width of a road starts: both in metres. Before the first it is as wide as there. */
export type WidthList = [fromM: number, widthM: number][];

const USUAL_M = 7;
const UNKNOWN_M = 6; // on a real road that the map does not have
const NARROWEST_M = 2.8; // two riders still have to fit beside each other
const PATH_COUNTS_M = 4; // a ride is more often on the road than on the path beside it: a path has to be this much closer

export function widthAt(widths: WidthList, distanceM: number): number {
  let found = widths[0]?.[1] ?? USUAL_M;
  for (const [fromM, widthM] of widths) {
    if (fromM > distanceM) break;
    found = widthM;
  }
  return found;
}

/** Finds out how wide a road is, from the kinds of the ways of a map. */
export function widthsAlong(drawn: Parameters<typeof valuesAlong>[0], lengthM: number, ways: readonly Way[]): WidthList {
  const road = drawn.filter(({ distanceM }) => distanceM >= 0 && distanceM <= lengthM); // the roads to the roundabouts are not on a map
  const lines = ways.flatMap(({ kind, widthM, line }) => (kind === "water" ? [] : [{ value: Math.max(NARROWEST_M, widthM), line, lessLikelyM: kind === "path" ? PATH_COUNTS_M : 0 }]));
  // Where the map has no road, it goes on as wide as it was.
  const known = valuesAlong<number | undefined>(road, lines, undefined).filter((part): part is [number, number] => part[1] !== undefined);
  return known.length > 0 ? known.filter(([, widthM], i) => widthM !== known[i - 1]?.[1]) : [[0, UNKNOWN_M]];
}
