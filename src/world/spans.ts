// SPDX-License-Identifier: AGPL-3.0-or-later
import { RoadFinder } from "../core/route/road-finder.ts";
import type { Road } from "../core/route/route.ts";
import type { Way } from "../core/route/way.ts";

const BESIDE_M = 8; // a ride and a map are never at exactly the same place
const SAMPLE_M = 5;
const MOST_GAP = 2; // samples
const SHORTEST = { bridge: 2, tunnel: 4 }; // samples; what is shorter is only a pipe below the road
const TUNNEL_SAMPLES = 10; // short tunnels get a little longer, or no land would fit on them

export interface Span {
  kind: "bridge" | "tunnel";
  /** The first and last of `road.drawn`. */
  from: number;
  to: number;
  lengthM: number;
}

/** Whether two directions are about the same, or opposite. */
export const isAlong = (a: number, b: number): boolean => Math.abs(Math.cos(a - b)) > 0.87;

/** Where the road of a ride goes over a bridge or through a tunnel. */
export class Spans {
  readonly all: readonly Span[];
  private bySample = new Map<number, Span>();

  constructor(ways: readonly Way[], road: Road) {
    const { drawn } = road;
    const finder = new RoadFinder(drawn, 50);
    const marked = { bridge: new Set<number>(), tunnel: new Set<number>() };
    for (const { kind, line, on } of ways) {
      if (on === "land" || kind !== "street") continue;
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        const [dx, dy] = [b.east - a.east, b.north - a.north];
        const length = Math.hypot(dx, dy);
        if (length < 0.1) continue;
        const near = finder.within(Math.min(a.east, b.east) - BESIDE_M, Math.min(a.north, b.north) - BESIDE_M, Math.max(a.east, b.east) + BESIDE_M, Math.max(a.north, b.north) + BESIDE_M);
        for (const j of near) {
          if (drawn[j]!.isTurn) continue;
          const { east, north, heading } = drawn[j]!;
          const along = ((east - a.east) * dx + (north - a.north) * dy) / length;
          const aside = Math.abs((east - a.east) * dy - (north - a.north) * dx) / length;
          if (along >= -1 && along <= length + 1 && aside < BESIDE_M && isAlong(heading, Math.atan2(dy, dx))) marked[on].add(j);
        }
      }
    }
    const all: Span[] = [];
    const [first, last] = [drawn.findIndex(({ isTurn }) => !isTurn), drawn.findLastIndex(({ isTurn }) => !isTurn)];
    for (const kind of ["tunnel", "bridge"] as const) {
      let [from, to] = [-1, -1];
      const finish = () => {
        if (from < 0 || to - from < SHORTEST[kind]) return;
        const more = kind === "tunnel" ? Math.max(0, Math.ceil((TUNNEL_SAMPLES - to + from) / 2)) : 0;
        const span = { kind, from: Math.max(first, from - more), to: Math.min(last, to + more), lengthM: 0 };
        span.lengthM = (span.to - span.from) * SAMPLE_M;
        for (let i = span.from; i <= span.to; i++) if (this.bySample.has(i)) return;
        for (let i = span.from; i <= span.to; i++) this.bySample.set(i, span);
        all.push(span);
      };
      for (const i of [...marked[kind]].sort((a, b) => a - b)) {
        if (from < 0 || i - to > MOST_GAP + 1) {
          finish();
          from = i;
        }
        to = i;
      }
      finish();
    }
    this.all = all;
  }

  /** The span that a sample of `road.drawn` is on, also if it is its first or last. */
  at(sample: number): Span | undefined {
    return this.bySample.get(sample);
  }

  /** Whether the road from this sample to the next is on a bridge or in a tunnel. */
  between(sample: number, kind: Span["kind"]): boolean {
    const span = this.bySample.get(sample);
    return span?.kind === kind && sample < span.to;
  }
}

/** How far the land goes down below a bridge, at a sample of the road. */
export function gullyM({ from, to, lengthM }: Span, sample: number): number {
  const part = Math.min(1, (Math.min(sample - from, to - sample) * SAMPLE_M) / (0.3 * lengthM));
  return Math.min(12, 1.5 + 0.15 * lengthM) * part * part * (3 - 2 * part);
}
