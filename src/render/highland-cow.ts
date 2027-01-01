// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import { PLAIN, SHAGGY } from "./made-of.ts";

/** A cut through a part of the body: how far ahead and up its middle is, and half its width and height. */
type Cut = readonly [ahead: number, up: number, wide: number, high: number];
const TRUNK: readonly Cut[] = [[-0.93, 1.0, 0.03, 0.05], [-0.9, 1.0, 0.17, 0.2], [-0.78, 0.99, 0.3, 0.32], [-0.5, 0.96, 0.36, 0.38], [-0.1, 0.92, 0.39, 0.39], [0.25, 0.93, 0.37, 0.4], [0.52, 0.98, 0.34, 0.42]];
const NECK: readonly Cut[] = [[0.75, 1.07, 0.26, 0.35], [0.95, 1.17, 0.19, 0.27], [1.1, 1.24, 0.15, 0.2], [1.18, 1.27, 0.03, 0.04]];
const LOW_NECK: readonly Cut[] = [[0.76, 0.9, 0.26, 0.32], [0.95, 0.7, 0.2, 0.25], [1.07, 0.5, 0.15, 0.19], [1.1, 0.42, 0.03, 0.04]];
// The head, from the top between the horns to the nose: how far along, and half its width and height.
const HEAD = [[-0.04, 0.03, 0.03], [0, 0.12, 0.1], [0.1, 0.155, 0.145], [0.2, 0.14, 0.14], [0.32, 0.105, 0.11], [0.42, 0.1, 0.095], [0.47, 0.085, 0.075], [0.5, 0.02, 0.02]] as const;
const SIDES = 16;
const [HORN, TIP, HOOF, NOSE, NOSTRIL] = [0xd8cbb0, 0x3a322c, 0x23201e, 0xc79c86, 0x5a3a34].map((hex) => new Color(hex)) as [Color, Color, Color, Color, Color];

interface Ring { middle: Vector3; side: Vector3; up: Vector3 }

/** Collects smooth skin and locks of hair. */
class Hide {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private surfaces: number[] = [];

  corner(place: Vector3, normal: Vector3, color: Color, made: number, x = 0, y = 0): void {
    this.positions.push(...place.toArray());
    this.normals.push(...normal.toArray());
    this.colors.push(...color.toArray());
    this.surfaces.push(x, y, made);
  }

  /** A skin over rings, one after the other. */
  skin(rings: readonly Ring[], colorAt: (ring: number) => Color, made = PLAIN): void {
    let alongM = 0;
    for (let i = 1; i < rings.length; i++) {
      const [a, b] = [rings[i - 1]!, rings[i]!];
      const nextM = alongM + a.middle.distanceTo(b.middle);
      for (let k = 0; k < SIDES; k++) {
        const corners = [[a, k, alongM, i - 1], [a, k + 1, alongM, i - 1], [b, k + 1, nextM, i], [b, k, nextM, i]] as const;
        for (const c of [0, 1, 2, 0, 2, 3]) {
          const [ring, step, x, at] = corners[c]!;
          const turn = (step / SIDES) * 2 * Math.PI;
          const place = onRing(ring, turn);
          this.corner(place, outOf(ring, turn), colorAt(at), made, x + 20, place.y);
        }
      }
      alongM = nextM;
    }
  }

  /** A lock that hangs from a place, seen from both sides. It is lit like the skin below it. */
  lock(from: Vector3, out: Vector3, longM: number, wideM: number, color: Color): void {
    const across = new Vector3(0, 1, 0).cross(out);
    if (across.lengthSq() < 0.01) across.set(1, 0, 0);
    across.normalize().multiplyScalar(wideM);
    const middle = from.clone().addScaledVector(out, longM * 0.22).add(new Vector3(0, -longM * 0.45, 0));
    const tip = from.clone().addScaledVector(out, longM * 0.16).add(new Vector3(0, -longM, 0));
    const [dark, light] = [color.clone().multiplyScalar(0.9), color.clone().multiplyScalar(1.12)];
    const places: [Vector3, Color][] = [[from.clone().sub(across), dark], [from.clone().add(across), dark], [middle.clone().add(across), color], [middle.clone().sub(across), color], [tip, light]];
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [3, 2, 4], [1, 0, 2], [2, 0, 3], [2, 3, 4]] as const) for (const k of [a, b, c]) this.corner(places[k]![0], out, places[k]![1], PLAIN);
  }

  /** Moved to its place. */
  addTo(all: { positions: number[]; normals: number[]; colors: number[]; surfaces: number[] }, x: number, z: number, turn: number, size: number): void {
    const up = new Vector3(0, 1, 0);
    for (let i = 0; i < this.positions.length; i += 3) {
      all.positions.push(...new Vector3().fromArray(this.positions, i).multiplyScalar(size).applyAxisAngle(up, turn).add(new Vector3(x, 0, z)).toArray());
      all.normals.push(...new Vector3().fromArray(this.normals, i).applyAxisAngle(up, turn).toArray());
    }
    for (const value of this.colors) all.colors.push(value);
    for (const value of this.surfaces) all.surfaces.push(value);
  }
}

const onRing = ({ middle, side, up }: Ring, turn: number) => middle.clone().addScaledVector(side, Math.sin(turn)).addScaledVector(up, Math.cos(turn));
const outOf = ({ side, up }: Ring, turn: number) => side.clone().multiplyScalar(Math.sin(turn) / side.lengthSq()).addScaledVector(up, Math.cos(turn) / up.lengthSq()).normalize();

/** Rings round a line. The cow looks along z, and its right side is at negative x. */
function ringsOn(line: readonly { place: Vector3; wide: number; high: number }[]): Ring[] {
  return line.map(({ place, wide, high }, i) => {
    const along = line[Math.min(line.length - 1, i + 1)]!.place.clone().sub(line[Math.max(0, i - 1)]!.place).normalize();
    // The top of a ring looks up, or for a leg ahead.
    const side = Math.abs(along.y) > 0.9 ? new Vector3(-Math.sign(along.y), 0, 0) : new Vector3(0, 1, 0).cross(along).normalize();
    const up = along.clone().cross(side).normalize();
    return { middle: place, side: side.multiplyScalar(wide), up: up.multiplyScalar(high) };
  });
}
/** Smoother: with more rings in between. */
function between(rings: readonly Ring[], count: number): Ring[] {
  const at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))]!;
  const curve = (key: keyof Ring, i: number, t: number) => {
    const [a, b, c, d] = [at(i - 1)[key], at(i)[key], at(i + 1)[key], at(i + 2)[key]];
    const t2 = t * t, t3 = t2 * t;
    return new Vector3().addScaledVector(a, (-t3 + 2 * t2 - t) / 2).addScaledVector(b, (3 * t3 - 5 * t2 + 2) / 2).addScaledVector(c, (-3 * t3 + 4 * t2 + t) / 2).addScaledVector(d, (t3 - t2) / 2);
  };
  return [...rings.slice(0, -1).flatMap((_, i) => Array.from({ length: count }, (_, k) => ({ middle: curve("middle", i, k / count), side: curve("side", i, k / count), up: curve("up", i, k / count) }))), rings.at(-1)!];
}

/** One highland cow, 1.3 m high at its back. */
function cow(coat: Color, grazes: boolean, random: () => number): Hide {
  const hide = new Hide();
  const shade = () => coat.clone().multiplyScalar(0.88 + 0.28 * random());
  const body = between(ringsOn([...TRUNK, ...(grazes ? LOW_NECK : NECK)].map(([ahead, up, wide, high]) => ({ place: new Vector3(0, up, ahead), wide, high }))), 3);
  const deep = coat.clone().multiplyScalar(0.92);
  hide.skin(body, () => deep, SHAGGY);
  // Rows of locks, from the belly up, so that the upper ones lie over the lower ones.
  for (let i = 0; i < 620; i++) {
    const from = 2 + Math.floor(random() * (body.length - 4));
    const [near, next, part] = [body[from]!, body[from + 1]!, random()];
    const ring = { middle: near.middle.clone().lerp(next.middle, part), side: near.side.clone().lerp(next.side, part), up: near.up.clone().lerp(next.up, part) };
    const turn = (random() < 0.5 ? 1 : -1) * (0.25 + 1.75 * random());
    const out = outOf(ring, turn);
    const isLow = Math.cos(turn) < 0;
    hide.lock(onRing(ring, turn).addScaledVector(out, 0.008), out, isLow ? 0.24 + 0.16 * random() : 0.13 + 0.1 * random(), 0.02 + 0.016 * random(), shade());
  }
  for (const [ahead, side] of [[0.46, 0.19], [0.54, -0.19], [-0.6, 0.2], [-0.5, -0.2]] as const) {
    const leg = between(ringsOn([[0.95, 0.16], [0.7, 0.13], [0.45, 0.085], [0.28, 0.08], [0.12, 0.085]].map(([up, wide]) => ({ place: new Vector3(side, up!, ahead + (up! < 0.5 && ahead < 0 ? -0.05 : 0)), wide: wide!, high: wide! * 1.1 }))), 2);
    hide.skin(leg, () => deep, SHAGGY);
    hide.skin(ringsOn([[0.13, 0.085], [0.05, 0.1], [-0.2, 0.1]].map(([up, wide]) => ({ place: new Vector3(side, up!, ahead + (ahead < 0 ? -0.05 : 0)), wide: wide!, high: wide! * 1.1 }))), () => HOOF);
    for (let i = 0; i < 34; i++) {
      const ring = leg[Math.floor(random() * (leg.length - 2))]!;
      const turn = random() * 2 * Math.PI;
      hide.lock(onRing(ring, turn), outOf(ring, turn), 0.13 + 0.1 * random(), 0.02, shade());
    }
  }

  // The head hangs at the end of the neck.
  const [top, tilt] = grazes ? [new Vector3(0, 0.6, 1.02), 1.15] : [new Vector3(0, 1.4, 1.08), 0.72];
  const [along, over] = [new Vector3(0, -Math.sin(tilt), Math.cos(tilt)), new Vector3(0, Math.cos(tilt), Math.sin(tilt))];
  const on = (far: number, side: number, out: number) => top.clone().addScaledVector(along, far).add(new Vector3(side, 0, 0)).addScaledVector(over, out);
  const head = between(HEAD.map(([far, wide, high]) => ({ middle: on(far, 0, 0), side: new Vector3(wide, 0, 0), up: over.clone().multiplyScalar(high) })), 2);
  hide.skin(head, (ring) => (ring > 9 ? NOSE : deep));
  for (const side of [-1, 1]) {
    hide.skin(ringsOn([[0.455, 0.004], [0.47, 0.02], [0.492, 0.004]].map(([far, wide]) => ({ place: on(far!, side * 0.045, 0.045), wide: wide!, high: wide! }))), () => NOSTRIL);
    // Ears that hang, with long hair.
    const ear = ringsOn([[0.1, 0.02], [0.17, 0.05], [0.27, 0.05], [0.34, 0.01]].map(([out, wide]) => ({ place: on(0.05, side * out!, 0.0).add(new Vector3(0, -0.25 * (out! - 0.1), 0)), wide: 0.03, high: wide! })));
    hide.skin(ear, () => deep);
    for (let i = 0; i < 16; i++) hide.lock(on(0.05, side * (0.14 + 0.2 * random()), 0), new Vector3(side * 0.3, 0, 1 - 2 * (i % 2)).normalize(), 0.12 + 0.06 * random(), 0.016, shade());
    const horn = between(ringsOn([[0.06, 0.02, 0.045], [0.24, 0.0, 0.042], [0.42, 0.05, 0.035], [0.55, 0.17, 0.024], [0.6, 0.33, 0.004]].map(([out, up, wide]) => ({ place: on(0.01, side * out!, 0.04).add(new Vector3(0, up!, 0.04 * out!)), wide: wide!, high: wide! }))), 3);
    hide.skin(horn, (ring) => (ring > 9 ? TIP : HORN));
  }
  // The long fringe over its eyes.
  for (let i = 0; i < 70; i++) {
    const side = 0.25 * (random() - 0.5);
    hide.lock(on(0.0 + 0.13 * random(), side, 0.13 - Math.abs(side) * 0.3), over.clone().add(new Vector3(side * 3, 0, 0)).normalize(), 0.16 + 0.13 * random(), 0.016, shade());
  }
  // Its tail.
  hide.skin(ringsOn([[1.2, -0.9], [1.0, -0.98], [0.6, -0.99]].map(([up, ahead]) => ({ place: new Vector3(0, up!, ahead!), wide: 0.03, high: 0.03 }))), () => deep);
  for (let i = 0; i < 18; i++) hide.lock(new Vector3(0.03 * (random() - 0.5), 0.68 - 0.1 * random(), -0.99), new Vector3(Math.sin(i * 2.4), 0, Math.cos(i * 2.4)), 0.28 + 0.12 * random(), 0.018, shade());
  return hide;
}

const COATS = [0xb0622a, 0x9c4f22, 0xc98a4a, 0x3a2a22].map((hex) => new Color(hex));

/** Two or three of them, sometimes with a calf. `some`, from 0 to 1, decides which. */
export function highlandCows(some: number): BufferGeometry {
  let step = some * 1000;
  const random = () => { const value = Math.sin(++step * 12.9898) * 43758.5453; return value - Math.floor(value); };
  const all = { positions: [] as number[], normals: [] as number[], colors: [] as number[], surfaces: [] as number[] };
  const count = some < 0.35 ? 2 : 3;
  for (const [i, [x, z]] of ([[-1.7, 0.5], [1.7, 0.9], [0.2, -2.1]] as const).slice(0, count).entries()) {
    const isCalf = count === 3 && i === 1;
    const coat = COATS[Math.floor(random() * 3.4)]!;
    // The first one looks at the road.
    cow(coat, i !== 0 && !isCalf, random).addTo(all, x, z, i === 0 ? random() - 0.5 : 6 * random(), isCalf ? 0.66 : 1 + 0.1 * random());
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of [["position", all.positions], ["normal", all.normals], ["color", all.colors], ["surface", all.surfaces]] as const) geometry.setAttribute(name, new Float32BufferAttribute(values, 3));
  return geometry;
}
