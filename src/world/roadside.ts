// SPDX-License-Identifier: AGPL-3.0-or-later
import { Elevation } from "../core/route/elevation.ts";
import type { Road } from "../core/route/route.ts";
import type { Place } from "./generate.ts";

/** What people have built beside the road. */
export interface Roadside {
  /** Stands across the road; its height is that of the road. Its turn, like that of signs, is the way the rider goes. */
  arch: Place;
  signs: (Place & { sign: Sign })[];
  /** Each fence is a row of posts. */
  fences: Post[][];
  /** The long side with the door looks to the right of the turn. `lowestM` is the lowest land below it. */
  houses: (Place & { kind: "house" | "barn"; lowestM: number })[];
}

export type Post = Pick<Place, "east" | "north" | "height">;

export type Sign =
  | { kind: "distance"; km: number }
  | { kind: "climb"; lengthM: number; percent: number }
  | { kind: "top"; heightM: number }
  | { kind: "descent"; percent: number }
  | { kind: "bend"; isLeft: boolean };

const ARCH_M = 20; // ahead of the start, or the rider would begin below it and not see it
const SIGN_AWAY_M = 5.2; // from the middle of the road, as are the next two
const FENCE_AWAY_M = 7.6;
const HOUSE_AWAY_M = 24;
const POST_EVERY_M = 3;
const FARMS = 8;
const FARM_TRIES = 40;
const GARDEN_M = 27; // no fence this close to a house
const MOST_SLOPE_M = 1.8; // between the highest and the lowest corner of a house
const SHARP_BEND_M = 170; // radius
export const HOUSE_SIZES = { house: { long: 11, deep: 7.5 }, barn: { long: 15, deep: 9 } };

export function buildRoadside(road: Road, random: () => number, heightAt: (east: number, north: number) => number): Roadside {
  /** A place at a distance along the road, to the right of its middle. */
  const beside = (distanceM: number, rightM: number): Place => {
    const { east, north, heading } = road.at(distanceM);
    const place = { east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM };
    return { ...place, height: heightAt(place.east, place.north), sizeM: 1, turn: heading };
  };
  const isClear = ({ east, north }: Place, clearM: number) => road.samples.every((s) => Math.hypot(s.east - east, s.north - north) >= clearM);

  const houses: Roadside["houses"] = [];
  const addHouse = (kind: "house" | "barn", place: Place): boolean => {
    const { long, deep } = HOUSE_SIZES[kind];
    const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([a, b]) => {
      const [x, y] = [(a! * long) / 2, (b! * deep) / 2];
      return heightAt(place.east + x * cos - y * sin, place.north + x * sin + y * cos);
    });
    const [lowestM, highestM] = [Math.min(...corners), Math.max(...corners)];
    if (highestM - lowestM > MOST_SLOPE_M || !isClear(place, HOUSE_AWAY_M - 1)) return false;
    houses.push({ ...place, kind, height: highestM + 0.15, lowestM });
    return true;
  };
  for (let farm = 0; farm < FARMS; farm++) {
    for (let i = 0; i < FARM_TRIES; i++) {
      const at = ((farm + 0.2 + 0.4 * random()) / FARMS) * road.lengthM;
      const side = random() < 0.5 ? -1 : 1;
      const away = HOUSE_AWAY_M + 14 * random();
      const place = beside(at, side * away);
      // The front looks at the road.
      const turn = place.turn + (side === 1 ? Math.PI : 0) + (random() - 0.5) * 0.5;
      if (!addHouse("house", { ...place, turn })) continue;
      if (random() < 0.6) addHouse("barn", { ...beside(at + 19, side * (away + 7)), turn: turn + Math.PI / 2 });
      break;
    }
  }

  const fences: Post[][] = [];
  for (const side of [-1, 1]) {
    for (let at = 40 * random(); at < road.lengthM - 60; at += 60 + 220 * random()) {
      const endM = Math.min(road.lengthM, at + 60 + 170 * random());
      let posts: Post[] = [];
      const finish = () => {
        if (posts.length > 5) fences.push(posts);
        posts = [];
      };
      for (; at < endM; at += POST_EVERY_M) {
        const place = beside(at, side * FENCE_AWAY_M);
        const isFree = isClear(place, FENCE_AWAY_M - 0.6) && houses.every((h) => Math.hypot(h.east - place.east, h.north - place.north) > GARDEN_M);
        if (isFree) posts.push({ east: place.east, north: place.north, height: place.height });
        else finish();
      }
      finish();
    }
  }

  const signs: Roadside["signs"] = [];
  const addSign = (distanceM: number, sign: Sign, side = 1) => signs.push({ ...beside(distanceM, side * SIGN_AWAY_M), sign });
  for (let km = 1; km * 1000 < road.lengthM; km++) addSign(km * 1000, { kind: "distance", km });
  for (const { startM, lengthM } of new Elevation(road).climbs) {
    const topM = startM + lengthM;
    const top = road.at(topM).height;
    addSign(startM - 60, { kind: "climb", lengthM, percent: ((top - road.at(startM).height) / lengthM) * 100 });
    addSign(topM, { kind: "top", heightM: top });
    let steepest = 0;
    for (let at = topM; at < topM + road.lengthM && road.at(at).gradientPercent < 1; at += 5) steepest = Math.min(steepest, road.at(at).gradientPercent);
    if (steepest < -4) addSign(topM + 60, { kind: "descent", percent: -steepest });
  }
  for (let at = 0; at < road.lengthM; at += 18) {
    const turn = road.at(at + 10).heading - road.at(at - 10).heading;
    const bend = Math.atan2(Math.sin(turn), Math.cos(turn)) / 20; // 1 / radius
    // On the outside, where a rider looks.
    if (Math.abs(bend) > 1 / SHARP_BEND_M) addSign(at, { kind: "bend", isLeft: bend > 0 }, bend > 0 ? 1 : -1);
  }

  return { arch: { ...beside(ARCH_M, 0), height: road.at(ARCH_M).height }, signs, fences, houses };
}
