// SPDX-License-Identifier: AGPL-3.0-or-later
import { isRoute, type Route } from "./route.ts";

// The routes that come with the game are kept small: not all places of a road, but the steps from each to the next, one
// after the other, in whole decimetres to the east, to the north and up. Routes of riders keep the plain format.

type Packed = Omit<Route, "segments"> & { segments: (Omit<Route["segments"][number], "points"> & { steps: number[] })[] };

const PER_M = 10;

export function packRoute(route: Route): Packed {
  return {
    ...route,
    segments: route.segments.map(({ points, ...rest }) => {
      let last = [0, 0, 0];
      const steps = points.flatMap((point) => {
        const now = point.map((value) => Math.round(value * PER_M));
        const step = now.map((value, axis) => value - last[axis]!);
        last = now;
        return step;
      });
      return { ...rest, steps };
    }),
  };
}

/** Makes a route of what is in a file of the game. Undefined if it is something else. */
export function unpackRoute(value: unknown): Route | undefined {
  const packed = value as Partial<Packed> | null | undefined;
  if (!Array.isArray(packed?.segments)) return undefined;
  const segments = packed.segments.map(({ steps, ...rest }) => {
    const points: [number, number, number][] = [];
    let [east, north, height] = [0, 0, 0];
    for (let i = 0; i < (steps?.length ?? 0); i += 3) {
      east += steps[i]!;
      north += steps[i + 1]!;
      height += steps[i + 2]!;
      points.push([east / PER_M, north / PER_M, height / PER_M]);
    }
    return { ...rest, points };
  });
  const route = { ...packed, segments };
  return isRoute(route) ? route : undefined;
}
