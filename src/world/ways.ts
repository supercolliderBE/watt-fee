// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { Way } from "../core/route/way.ts";
import type { Land } from "./land.ts";
import type { Flat } from "./shapes.ts";
import { gullyM, isAlong, type Spans } from "./spans.ts";

const SEEN_M = 600; // from the road; what is further away is left out
const STEP_M = 10;
const NEAR_M = 30;
const SAME_ROAD_M = 10; // a road beside ours, in the same direction, is ours
const EDGE_M = 1.8; // from the middle of our road; a side road begins here, just below our tarmac
const BANK_M = 5; // and a stream here
const ROOM_M = 5.2; // to ride below a bridge
const JOIN_M = [4.5, 10] as const; // here a side road comes up to the height of ours
const BELOW_TARMAC_M = 0.09;

type Kind = Way["kind"];
/** `isBridge`: it goes straight from the height of its one end to that of the other. */
export interface PlacedWay { kind: Kind; widthM: number; line: Flat[]; isBridge: boolean }

/** The real side roads, paths and rivers around a road, sorted by the part of the road that they belong to. */
export class Ways {
  private byStretch = new Map<number, PlacedWay[]>();
  private road: Road;
  private roadFinder: RoadFinder;
  private pieces: { a: Flat; b: Flat; halfM: number }[] = [];
  private finder: RoadFinder;

  constructor(ways: readonly Way[], road: Road, spans: Spans, stretchSamples: number) {
    this.road = road;
    this.roadFinder = new RoadFinder(road.drawn, 100);
    const { drawn } = road;
    const stretchOf = (index: number) => Math.floor(index / stretchSamples);
    const add = (stretch: number, way: PlacedWay) => {
      if (way.line.length < 2) return;
      const others = this.byStretch.get(stretch);
      if (others) others.push(way);
      else this.byStretch.set(stretch, [way]);
      way.line.slice(1).forEach((b, i) => this.pieces.push({ a: way.line[i]!, b, halfM: way.widthM / 2 }));
    };
    for (const { kind, widthM, line, on } of ways) {
      if (on === "tunnel") continue;
      let part: Flat[] = [];
      let stretch = -1;
      const finish = () => {
        add(stretch, { kind, widthM, line: part, isBridge: false });
        part = [];
      };
      const places = this.divided(line);
      if (on === "bridge") {
        const nearest = places.map(({ place }) => this.roadFinder.nearest(place.east, place.north, SEEN_M, (i) => !drawn[i]!.isRepeat));
        const ours = places.filter(({ heading }, i) => nearest[i] && nearest[i].awayM < SAME_ROAD_M && isAlong(heading, drawn[nearest[i].index]!.heading));
        if (nearest[0] && ours.length < places.length / 3) add(stretchOf(nearest[0].index), { kind, widthM, line: places.map(({ place }) => place), isBridge: true });
        continue;
      }
      for (const { place, heading } of places) {
        const near = this.roadFinder.nearest(place.east, place.north, SEEN_M, (i) => !drawn[i]!.isRepeat);
        let isShown = near !== undefined;
        if (near && near.awayM < SAME_ROAD_M) {
          const span = spans.at(near.index);
          const isApart = span && (span.kind === "tunnel" || gullyM(span, near.index) > 1.5); // it goes below our bridge, or over our tunnel
          if (kind !== "water" && isAlong(heading, drawn[near.index]!.heading)) isShown = false;
          else if (near.awayM < (kind === "water" ? BANK_M : EDGE_M)) isShown = isApart === true;
        }
        if (!isShown || !near) {
          finish();
          continue;
        }
        part.push(place);
        const here = stretchOf(near.index);
        if (part.length > 1 && here !== stretch) {
          finish();
          part = [place];
        }
        stretch = here;
      }
      finish();
    }
    this.finder = new RoadFinder(this.pieces.map(({ a, b }) => ({ east: (a.east + b.east) / 2, north: (a.north + b.north) / 2 })), 25);
  }

  /** `land` is only needed here: working it out for a whole route would take long. */
  lines(stretch: number, land: Land): PlacedWay[] {
    return (this.byStretch.get(stretch) ?? []).filter((way) => !way.isBridge || this.hasRoom(way, land));
  }

  /** Whether there is room for something this wide. */
  isFree(east: number, north: number, wideM: number): boolean {
    const reach = STEP_M / 2 + 5 + wideM;
    return this.finder.within(east - reach, north - reach, east + reach, north + reach).every((i) => {
      const { a, b, halfM } = this.pieces[i]!;
      const [dx, dy] = [b.east - a.east, b.north - a.north];
      const part = Math.max(0, Math.min(1, ((east - a.east) * dx + (north - a.north) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(a.east + dx * part - east, a.north + dy * part - north) > halfM + wideM;
    });
  }

  /** The height of a side road at a place: that of the land, but beside our road it comes up to it. */
  heightAt({ east, north }: Flat, land: Land): number {
    const height = land.heightAt(east, north);
    const near = this.roadFinder.nearest(east, north, JOIN_M[1]);
    if (!near) return height;
    const sample = this.road.drawn[near.index]!;
    const alongM = (east - sample.east) * Math.cos(sample.heading) + (north - sample.north) * Math.sin(sample.heading);
    const higherM = sample.height + (alongM * sample.gradientPercent) / 100 - BELOW_TARMAC_M - height;
    if (higherM < 0 || higherM > 1) return height;
    return height + higherM * Math.min(1, (JOIN_M[1] - near.awayM) / (JOIN_M[1] - JOIN_M[0]));
  }

  /** The heights along a bridge. */
  static deck({ line }: PlacedWay, land: Land): number[] {
    const [first, last] = [line[0]!, line.at(-1)!].map(({ east, north }) => land.heightAt(east, north)) as [number, number];
    return line.map((_, i) => first + ((last - first) * i) / (line.length - 1) + 0.1);
  }

  /** A bridge that would be in the way of the rider is not shown: the map does not tell how high it is. */
  private hasRoom(way: PlacedWay, land: Land): boolean {
    const deck = Ways.deck(way, land);
    return way.line.every(({ east, north }, i) => {
      const near = this.roadFinder.nearest(east, north, 6 + way.widthM / 2);
      const overM = near ? deck[i]! - this.road.drawn[near.index]!.height : Infinity;
      return overM > ROOM_M || overM < -2;
    });
  }

  /** More places on a line, very close together where it is close to our road. */
  private divided(line: Flat[]): { place: Flat; heading: number }[] {
    return line.flatMap((a, i) => {
      const b = line[i + 1];
      const before = line[i - 1];
      if (!b) return before ? [{ place: a, heading: Math.atan2(a.north - before.north, a.east - before.east) }] : [];
      const [length, heading] = [Math.hypot(b.east - a.east, b.north - a.north), Math.atan2(b.north - a.north, b.east - a.east)];
      const places: { place: Flat; heading: number }[] = [];
      for (let at = 0; at < length;) {
        const place = { east: a.east + ((b.east - a.east) * at) / length, north: a.north + ((b.north - a.north) * at) / length };
        places.push({ place, heading });
        const near = this.roadFinder.nearest(place.east, place.north, NEAR_M);
        at += near ? Math.min(STEP_M, Math.max(1, near.awayM - 6)) : STEP_M;
      }
      return places;
    });
  }
}
