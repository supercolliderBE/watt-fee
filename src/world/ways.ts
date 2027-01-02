// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import { RING_M } from "../core/route/turning-place.ts";
import type { Way } from "../core/route/way.ts";
import type { Land } from "./land.ts";
import type { Flat } from "./shapes.ts";
import { gullyM, isAlong, type Spans } from "./spans.ts";

const SEEN_M = 600; // from the road; what is further away is left out
const STEP_M = 10;
const NEAR_M = 30;
const SAME_ROAD_M = 10; // a road beside ours, in the same direction, is ours
const EDGE_M = 1.2; // from the middle of our road; a side road begins here, just below our tarmac
const MERGE_M = 40; // a road that joins ours may go beside it this long
const STUB_M = 60; // shorter roads that end nowhere, such as those to a garage, are left out
const ISLAND_M = 200; // as are shorter ones without any connection
const LONG_TUNNEL_M = 150;
const BANK_M = 5; // and a stream here
const ROOM_M = 5.2; // to ride below a bridge
const JOIN_M = [4.5, 10] as const; // here a side road comes up to the height of ours
const BELOW_TARMAC_M = 0.09;

type Kind = Way["kind"];
/** `isBridge`: it goes straight from the height of its one end to that of the other. */
export interface PlacedWay { kind: Kind; widthM: number; line: (Flat & { /** It just stops here. */ isEnd?: boolean })[]; isBridge: boolean }
/** `index` is the nearest part of `road.drawn`. */
type Run = Omit<PlacedWay, "line"> & { line: (PlacedWay["line"][number] & { index: number })[] };
interface Piece { a: Flat; b: Flat; halfM: number }

/** The real side roads, paths and rivers around a road, sorted by the part of the road that they belong to. */
export class Ways {
  private byStretch = new Map<number, PlacedWay[]>();
  private road: Road;
  private roadFinder: RoadFinder;
  private pieces: Piece[] = [];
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
    const nearestOf = ({ east, north }: Flat) => this.roadFinder.nearest(east, north, SEEN_M, (i) => !drawn[i]!.isRepeat);
    const isOnIsland = ({ east, north }: Flat) => road.turns?.some((turn) => Math.hypot(turn.east - east, turn.north - north) < RING_M) ?? false;
    const runs: Run[] = [];
    for (const { kind, widthM, line, on } of ways) {
      const isWater = kind === "water";
      if (on === "tunnel" && (isWater || lengthOf(line) > LONG_TUNNEL_M)) continue; // short ones go on over the land
      const places = this.divided(line).map((place) => ({ ...place, near: nearestOf(place.place) }));
      const isBeside = places.map(({ heading, near }) => near !== undefined && near.awayM < SAME_ROAD_M && isAlong(heading, drawn[near.index]!.heading));
      if (on === "bridge") {
        const run = places.flatMap(({ place, near }) => (near ? [{ ...place, index: near.index }] : []));
        if (run.length > 1 && isBeside.filter(Boolean).length < places.length / 3) runs.push({ kind, widthM, line: run, isBridge: true });
        continue;
      }
      // Only what goes beside our road for a while is the same road. Others just join it at a sharp angle.
      const isOurs = new Array<boolean>(places.length).fill(false);
      for (let first = 0; first < places.length && !isWater; first++) {
        if (!isBeside[first]) continue;
        let end = first;
        while (isBeside[end + 1]) end++;
        const isAll = first === 0 && end === places.length - 1;
        if (isAll || lengthOf(places.slice(first, end + 1).map(({ place }) => place)) > MERGE_M) isOurs.fill(true, first, end + 1);
        first = end;
      }
      let run: Run["line"] = [];
      let startsCut = false;
      const finish = (isCut: boolean) => {
        const isScrap = startsCut && isCut && lengthOf(run) < STUB_M; // a path that only leaves our road for a moment
        if (run.length > 1 && !isScrap) {
          // What was cut off beside our road goes on to it.
          if (startsCut) run.unshift(...this.joinTo(run[0]!));
          if (isCut) run.push(...this.joinTo(run.at(-1)!));
          runs.push({ kind, widthM, line: run, isBridge: false });
        }
        run = [];
        startsCut = isCut;
      };
      places.forEach(({ place, near }, i) => {
        const span = near && near.awayM < SAME_ROAD_M ? spans.at(near.index) : undefined;
        const isApart = span !== undefined && (span.kind === "tunnel" || gullyM(span, near!.index) > 1.5); // it goes below our bridge, or over our tunnel
        const isOnRoad = (near !== undefined && near.awayM < (isWater ? BANK_M : EDGE_M) && !isApart) || isOnIsland(place);
        if (near && !isOurs[i] && !isOnRoad) run.push({ ...place, index: near.index });
        else finish(isOurs[i] === true);
      });
      finish(false);
    }
    for (const run of this.withoutStubs(runs)) {
      if (run.isBridge) {
        add(stretchOf(run.line[0]!.index), run);
        continue;
      }
      let from = 0;
      for (let i = 1; i <= run.line.length; i++) {
        if (i < run.line.length && stretchOf(run.line[i]!.index) === stretchOf(run.line[from + 1]!.index)) continue;
        add(stretchOf(run.line[Math.min(from + 1, run.line.length - 1)]!.index), { ...run, line: run.line.slice(from, i) });
        from = i - 1;
      }
    }
    this.finder = finderOf(this.pieces);
  }

  /** From a place beside our road straight to its edge. */
  private joinTo(place: Run["line"][number]): Run["line"] {
    const { east, north } = this.road.drawn[place.index]!;
    const awayM = Math.hypot(east - place.east, north - place.north);
    if (awayM > 1.6 * SAME_ROAD_M || awayM < EDGE_M) return [];
    const part = 1 - EDGE_M / awayM;
    return [{ east: place.east + (east - place.east) * part, north: place.north + (north - place.north) * part, index: place.index }];
  }

  /** Leaves out short roads and paths that end nowhere, and small groups that are not joined to anything. The other loose ends are joined to our road if it is close, or else fade. */
  private withoutStubs(all: Run[]): Run[] {
    let runs = all;
    const looseEnds = (): Map<Run, [boolean, boolean]> => {
      const pieces = runs.flatMap((run) => run.line.slice(1).map((b, i) => ({ a: run.line[i]!, b, halfM: run.widthM / 2, run })));
      const finder = finderOf(pieces);
      const isLoose = (run: Run, end: Run["line"][number]) => {
        const awayM = this.roadFinder.nearest(end.east, end.north, SEEN_M)?.awayM ?? SEEN_M;
        if (awayM < EDGE_M + 1.5 || awayM > SEEN_M - 50) return false;
        const reach = STEP_M / 2 + 6;
        return finder.every(end.east - reach, end.north - reach, end.east + reach, end.north + reach,
          (i) => pieces[i]!.run === run || awayFrom(pieces[i]!, end) > pieces[i]!.halfM + 1);
      };
      return new Map(runs.filter(({ kind }) => kind !== "water").map((run) => [run, [isLoose(run, run.line[0]!), isLoose(run, run.line.at(-1)!)]]));
    };
    for (let round = 0; round < 4; round++) {
      const loose = looseEnds();
      const kept = runs.filter((run) => {
        const ends = loose.get(run);
        if (!ends || (!ends[0] && !ends[1])) return true;
        return lengthOf(run.line) > (ends[0] && ends[1] ? ISLAND_M : STUB_M);
      });
      if (kept.length === runs.length) break;
      runs = kept;
    }
    for (const [run, [first, last]] of looseEnds()) {
      const [start, end] = [run.line[0]!, run.line.at(-1)!];
      const [toStart, toEnd] = [this.joinTo(start), this.joinTo(end)]; // if our road is close
      if (first && toStart.length === 0) run.line[0] = { ...start, isEnd: true };
      if (last && toEnd.length === 0) run.line[run.line.length - 1] = { ...end, isEnd: true };
      if (first) run.line.unshift(...toStart);
      if (last) run.line.push(...toEnd);
    }
    return runs;
  }

  /** `land` is only needed here: working it out for a whole route would take long. */
  lines(stretch: number, land: Land): PlacedWay[] {
    // The map does not tell how high a bridge is. One that would be in the way of the rider becomes a crossing.
    return (this.byStretch.get(stretch) ?? []).map((way) => (way.isBridge && !this.hasRoom(way, land) ? { ...way, isBridge: false } : way));
  }

  /** Whether there is room for something this wide. With `besidesPaths`, small paths and tracks do not count. */
  isFree(east: number, north: number, wideM: number, besidesPaths = false): boolean {
    const reach = STEP_M / 2 + 5 + wideM;
    return this.finder.every(east - reach, north - reach, east + reach, north + reach, (i) => {
      const piece = this.pieces[i]!;
      return (besidesPaths && piece.halfM < 1.5) || awayFrom(piece, { east, north }) > piece.halfM + wideM;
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

  /** Whether the rider can pass below or above a bridge. */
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

const lengthOf = (line: readonly Flat[]) => line.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.east - line[i]!.east, b.north - line[i]!.north), 0);

const finderOf = (pieces: readonly Piece[]) => new RoadFinder(pieces.map(({ a, b }) => ({ east: (a.east + b.east) / 2, north: (a.north + b.north) / 2 })), 25);

/** From the middle of a piece of road to a place. */
function awayFrom({ a, b }: Piece, { east, north }: Flat): number {
  const [dx, dy] = [b.east - a.east, b.north - a.north];
  const part = Math.max(0, Math.min(1, ((east - a.east) * dx + (north - a.north) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.east + dx * part - east, a.north + dy * part - north);
}
