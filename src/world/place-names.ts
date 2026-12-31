// SPDX-License-Identifier: AGPL-3.0-or-later
import type { NamedPlace } from "../core/route/named-place.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { Sign } from "./roadside.ts";
import type { Village } from "./village.ts";

/** How far from the road the middle of a place can be, and how far along the road it can go on. */
const SIZES: Partial<Record<NamedPlace["kind"], { awayM: number; reachM: number }>> = {
  city: { awayM: 2000, reachM: 4000 }, town: { awayM: 900, reachM: 2000 }, village: { awayM: 500, reachM: 1000 }, hamlet: { awayM: 200, reachM: 400 }, quarter: { awayM: 300, reachM: 800 },
};
const HOUSES = { count: 3, nearM: 75 };
const STEP_M = 25;
const GAP_M = 150; // without houses, and the place has ended
const MARGIN_M = 30;
const LONELY = { awayM: 100, reachM: 60 }; // a hamlet with hardly any houses
const FIRST_M = 50; // after the arch at the start
const LAST_M = 120; // before the finish
const TOP_M = 250;
/** Countries that also have a sign with a line through the name where a place ends. */
const WITH_END = ["France", "Belgium", "Netherlands", "Luxembourg", "Germany", "Austria", "Italy", "Slovenia", "Spain", "Portugal", "Andorra", "Czechia", "Poland", "Hungary", "Slovakia", "Croatia", "Greece", "Denmark"];

/** Signs with the names of the places that a road goes through: where the houses begin, and in many countries where they end. */
export function placeSigns(road: Road, places: readonly NamedPlace[], country: string | undefined, village: Village | undefined): { distanceM: number; sign: Extract<Sign, { kind: "place" }> }[] {
  const finder = new RoadFinder(road.drawn, 100);
  const hasHouses = (at: number) => village?.hasMany(HOUSES.count, road.at(at), HOUSES.nearM) ?? false;
  /** How far the houses go on, before or after a place on the road. */
  const edgeOf = (middleM: number, way: 1 | -1, reachM: number) => {
    let lastM = middleM;
    for (let at = middleM; Math.abs(at - middleM) <= reachM && at >= 0 && at <= road.lengthM; at += way * STEP_M) {
      if (hasHouses(at)) lastM = at;
      else if (Math.abs(at - lastM) > GAP_M) break;
    }
    return lastM + way * MARGIN_M;
  };
  const found = places.flatMap((place) => {
    const size = SIZES[place.kind];
    if (!size || (place.kind === "quarter" && country !== "Japan")) return []; // there, a quarter is what a village is elsewhere
    const nearest = finder.nearest(place.east, place.north, size.awayM);
    if (!nearest) return [];
    const middleM = road.drawn[nearest.index]!.distanceM;
    let [fromM, toM] = [edgeOf(middleM, -1, size.reachM), edgeOf(middleM, 1, size.reachM)];
    if (toM - fromM <= 2 * MARGIN_M) {
      if (nearest.awayM > LONELY.awayM) return [];
      [fromM, toM] = [middleM - LONELY.reachM, middleM + LONELY.reachM];
    }
    return [{ place, middleM, fromM, toM }];
  }).sort((a, b) => a.middleM - b.middleM);
  return found.flatMap(({ place: { name, latin, irish }, middleM, fromM, toM }, i) => {
    const [before, after] = [found[i - 1], found[i + 1]];
    // Where one place goes over into the next, the new name stands halfway.
    const startM = Math.max(FIRST_M, fromM, before ? (before.middleM + middleM) / 2 : 0);
    const endM = Math.min(toM, after ? (middleM + after.middleM) / 2 : road.lengthM);
    if (startM > road.lengthM - LAST_M || endM < startM) return [];
    const sign = { kind: "place" as const, name, ...(latin && { latin }), ...(irish && { irish }) };
    const hasEnd = WITH_END.includes(country ?? "") && endM < road.lengthM - LAST_M && !(after && after.fromM < endM + 2 * MARGIN_M);
    return [{ distanceM: startM, sign: { ...sign, isEnd: false } }, ...(hasEnd ? [{ distanceM: endM, sign: { ...sign, isEnd: true } }] : [])];
  });
}

/** The name of the pass, or else of the mountain, that a climb goes to. */
export function nameOfTop(places: readonly NamedPlace[], { east, north }: { east: number; north: number }): string | undefined {
  const awayM = (place: NamedPlace) => Math.hypot(place.east - east, place.north - north);
  for (const kind of ["pass", "peak"]) {
    const near = places.filter((place) => place.kind === kind && awayM(place) < TOP_M).sort((a, b) => awayM(a) - awayM(b));
    if (near[0]) return near[0].name;
  }
  return undefined;
}
