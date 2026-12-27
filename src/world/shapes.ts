// SPDX-License-Identifier: AGPL-3.0-or-later

export type Flat = { east: number; north: number };

/** The part of a flat shape without hollows that is on the left of the line from `a` to `b`. */
export function leftOf(shape: readonly Flat[], a: Flat, b: Flat): Flat[] {
  return positivePart(shape, (p) => (b.east - a.east) * (p.north - a.north) - (b.north - a.north) * (p.east - a.east));
}

/** The part of a flat shape without hollows where `side`, which changes evenly from place to place, is not below 0. */
export function positivePart(shape: readonly Flat[], side: (place: Flat) => number): Flat[] {
  return shape.flatMap((p, i) => {
    const next = shape[(i + 1) % shape.length]!;
    const [here, there] = [side(p), side(next)];
    const kept = here >= 0 ? [p] : [];
    if (here * there < 0) {
      const part = here / (here - there);
      kept.push({ east: p.east + (next.east - p.east) * part, north: p.north + (next.north - p.north) * part });
    }
    return kept;
  });
}

/** What is left of a shape when another one, with its corners against the clock, is cut out. `keep` may give back some of what is cut out. */
export function without(shape: Flat[], hole: readonly Flat[], keep: (cut: Flat[]) => Flat[] = () => []): Flat[][] {
  const parts: Flat[][] = [];
  let rest = shape;
  hole.forEach((a, i) => {
    const b = hole[(i + 1) % hole.length]!;
    parts.push(leftOf(rest, b, a));
    rest = leftOf(rest, a, b);
  });
  return rest.length < 3 ? [shape] : [...parts, keep(rest)].filter((part) => part.length >= 3);
}

/** Cuts a shape along the triangles of the land, so that it can lie exactly on it. */
export function alongLand(shape: Flat[], cellM: number): Flat[][] {
  const [columns, rows] = [shape.map(({ east }) => Math.floor(east / cellM)), shape.map(({ north }) => Math.floor(north / cellM))];
  const parts: Flat[][] = [];
  for (let column = Math.min(...columns); column <= Math.max(...columns); column++) {
    for (let row = Math.min(...rows); row <= Math.max(...rows); row++) {
      const corner = (c: number, r: number) => ({ east: (column + c) * cellM, north: (row + r) * cellM });
      for (const triangle of [[corner(0, 0), corner(1, 0), corner(0, 1)], [corner(1, 0), corner(1, 1), corner(0, 1)]]) {
        const part = triangle.reduce<Flat[]>((left, a, i) => leftOf(left, a, triangle[(i + 1) % 3]!), shape);
        if (part.length >= 3) parts.push(part);
      }
    }
  }
  return parts;
}
