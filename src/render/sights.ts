// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, Vector3, type BufferGeometry } from "three";
import type { SightKind } from "../world/sights.ts";
import { highlandCows } from "./highland-cow.ts";
import { METAL, NO_WINDOWS, PLAIN, PLANKS, PLASTER, STONES, TILES, WALLS } from "./made-of.ts";
import { Faces } from "./faces.ts";

// Things that show which country this is, in the style of the real ones and without their emblems or names.
// The front looks along z. They reach a little into the ground, because that is never quite level.

const DEEP_M = 0.6;
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const [WHITE, CREAM, STONE, DARK_STONE, WOOD, OLD_WOOD, STEEL, DARK, GLASS, GOLD] = [0xf1efe8, 0xe9dcc0, 0xa59d90, 0x6f6b64, 0x6b4a30, 0x8c7c68, 0x9aa2a6, 0x23262a, 0x33475a, 0xc99a2e].map((hex) => new Color(hex)) as Ten;
type Ten = [Color, Color, Color, Color, Color, Color, Color, Color, Color, Color];
const ROUGH_WALL = WALLS.stone + NO_WINDOWS;

/** Collects the parts of one thing. */
export class Parts extends Faces {
  /** A round or many-sided form round an upright line, given as pairs of radius and height from the bottom up. */
  round(x: number, z: number, corners: readonly (readonly [radius: number, height: number])[], color: Color, made = PLAIN, sides = 14): void {
    for (let i = 1; i < corners.length; i++) {
      const [[low, from], [high, to]] = [corners[i - 1]!, corners[i]!];
      for (let k = 0; k < sides; k++) {
        const on = (radius: number, y: number, step: number) => at(x + radius * Math.sin((step / sides) * 2 * Math.PI), y, z + radius * Math.cos((step / sides) * 2 * Math.PI));
        const [a, b, c, d] = [on(low, from, k), on(low, from, k + 1), on(high, to, k + 1), on(high, to, k)];
        if (low < 1e-3) this.face([d, a, c], color, made);
        else this.face(high < 1e-3 ? [a, b, c] : [a, b, c, d], color, made);
      }
    }
  }

  /** A straight beam between two places. */
  beam(from: Vector3, to: Vector3, wide: number, color: Color, made = PLAIN): void {
    const along = to.clone().sub(from).normalize();
    const side = Math.abs(along.y) > 0.99 ? at(1, 0, 0) : at(0, 1, 0).cross(along).normalize();
    const up = along.clone().cross(side);
    const corner = (end: Vector3, a: number, b: number) => end.clone().addScaledVector(side, (a * wide) / 2).addScaledVector(up, (b * wide) / 2);
    for (const [a, b, c, d] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]] as const) this.face([corner(from, a, b), corner(from, c, d), corner(to, c, d), corner(to, a, b)], color, made);
    this.face([corner(to, 1, -1), corner(to, 1, 1), corner(to, -1, 1), corner(to, -1, -1)], color, made);
    this.face([corner(from, 1, 1), corner(from, 1, -1), corner(from, -1, -1), corner(from, -1, 1)], color, made);
  }

  /** A roof with its ridge along z, so that the front shows its gable. `y` is the height of its eaves. */
  gable(y: number, z: number, wide: number, high: number, deep: number, color: Color, wall: Color, made = TILES): void {
    const [x, front, back] = [wide / 2, z + deep / 2, z - deep / 2];
    this.face([at(-x, y, front), at(x, y, front), at(0, y + high, front)], wall, PLAIN);
    this.face([at(x, y, back), at(-x, y, back), at(0, y + high, back)], wall, PLAIN);
    for (const side of [1, -1]) {
      const [low, top] = [at(side * (x + 0.08), y - 0.05, 0), at(0, y + high + 0.03, 0)];
      const on = (place: Vector3, end: number) => place.clone().setZ(z + side * end * (deep / 2 + 0.08));
      this.face([on(low, 1), on(low, -1), on(top, -1), on(top, 1)], color, made);
      this.face([on(low, -1), on(low, 1), on(top, 1), on(top, -1)], wall, PLAIN);
    }
  }
}

const paint = (...hexes: number[]) => hexes.map((hex) => new Color(hex));
const bright = (hex: number, times: number) => new Color(hex).multiplyScalar(times);

function crossOn(parts: Parts, bottomY: number, heightM: number, wideM: number, thick: number, color: Color, made: number): void {
  parts.box(0, bottomY, 0, thick, heightM, thick, color, made);
  parts.box(0, bottomY + heightM * 0.66, 0, wideM, thick, thick * 0.98, color, made);
}

/** Sails on an axle that looks along z: four arms with a frame of cloth beside each. */
export function sails(parts: Parts, y: number, z: number, long: number, cloth: Color, frame: Color): void {
  for (let i = 0; i < 4; i++) {
    const turn = 0.35 + (i * Math.PI) / 2;
    const [along, side] = [at(Math.sin(turn), Math.cos(turn), 0), at(Math.cos(turn), -Math.sin(turn), 0)];
    const on = (far: number, beside: number, ahead = 0) => at(0, y, z + ahead).addScaledVector(along, far).addScaledVector(side, beside);
    parts.beam(on(0, 0), on(long, 0), 0.2, frame);
    const wide = long * 0.19;
    const corners = [on(long * 0.18, 0.1), on(long * 0.18, wide), on(long * 0.98, wide), on(long * 0.98, 0.1)];
    parts.face(corners, cloth);
    parts.face([...corners].reverse(), cloth);
    parts.beam(on(long * 0.18, wide), on(long * 0.98, wide), 0.08, frame);
    for (let k = 0; k <= 7; k++) parts.beam(on(long * (0.18 + 0.114 * k), 0, 0.03), on(long * (0.18 + 0.114 * k), wide, 0.03), 0.06, frame);
  }
  parts.box(0, y - 0.25, z, 0.5, 0.5, 0.5, frame);
}

function postBox(parts: Parts, color: Color): void {
  parts.round(0, 0, [[0.26, -DEEP_M], [0.26, 0.16], [0.225, 0.2], [0.225, 1.32], [0.28, 1.36], [0.28, 1.42], [0.2, 1.52], [0, 1.57]], color, PLAIN, 28);
  parts.box(0, 1.12, 0.215, 0.24, 0.04, 0.03, DARK);
  parts.box(0, 0.74, 0.215, 0.13, 0.18, 0.03, WHITE);
}

const MODELS: Record<Exclude<SightKind, "highlandCows">, (parts: Parts, some: number) => void> = {
  phoneBox(parts) {
    const [red, dark] = paint(0xb3121b, 0x7e0d14) as [Color, Color];
    parts.box(0, -DEEP_M, 0, 1, DEEP_M + 0.14, 1, dark);
    for (const x of [-0.41, 0.41]) for (const z of [-0.41, 0.41]) parts.box(x, 0.14, z, 0.12, 2.1, 0.12, red);
    parts.box(0, 2.1, 0, 0.96, 0.34, 0.96, red);
    parts.box(0, 2.44, 0, 1.02, 0.07, 1.02, red);
    parts.round(0, 0, [[0.68, 2.51], [0.52, 2.62], [0.25, 2.69], [0, 2.71]], red, PLAIN, 4);
    parts.box(0, 0.14, 0, 0.8, 1.96, 0.8, GLASS);
    for (const side of [1, -1]) {
      parts.box(0, 2.2, side * 0.47, 0.72, 0.15, 0.04, bright(0xf6efdc, 1.15));
      parts.box(side * 0.47, 2.2, 0, 0.04, 0.15, 0.72, bright(0xf6efdc, 1.15));
      parts.box(0, 0.14, side * 0.41, 0.74, 0.3, 0.04, red);
      parts.box(side * 0.41, 0.14, 0, 0.04, 0.3, 0.74, red);
      for (let k = 1; k <= 7; k++) {
        parts.box(0, 0.44 + k * 0.205, side * 0.41, 0.74, 0.03, 0.04, red);
        parts.box(side * 0.41, 0.44 + k * 0.205, 0, 0.04, 0.03, 0.74, red);
      }
      for (const off of [-0.24, 0.24]) {
        parts.box(off, 0.44, side * 0.41, 0.03, 1.66, 0.045, red);
        parts.box(side * 0.41, 0.44, off, 0.045, 1.66, 0.03, red);
      }
    }
  },
  redPostBox: (parts) => postBox(parts, new Color(0xb3121b)),
  greenPostBox: (parts) => postBox(parts, new Color(0x1d6b3c)),
  yellowPostBox(parts) {
    const yellow = new Color(0xf0bd17);
    parts.box(0, -DEEP_M, 0, 0.1, DEEP_M + 0.75, 0.1, DARK);
    parts.box(0, 0.7, 0, 0.58, 0.8, 0.4, yellow);
    parts.box(0, 1.5, 0, 0.64, 0.05, 0.46, yellow);
    parts.box(0, 1.3, 0.2, 0.42, 0.05, 0.03, DARK);
    parts.box(0, 0.85, 0.2, 0.26, 0.26, 0.02, WHITE);
  },
  woodenCross(parts) {
    parts.box(0, -DEEP_M, 0, 0.17, 3.4 + DEEP_M, 0.17, WOOD, PLANKS);
    parts.box(0, 2.15, 0, 1.45, 0.17, 0.165, WOOD, PLANKS);
    // A little roof against the snow.
    for (const side of [-1, 1]) parts.beam(at(0, 3.5, 0.06), at(side * 0.98, 2.72, 0.06), 0.09, OLD_WOOD, PLANKS);
    for (const side of [-1, 1]) parts.beam(at(0, 3.5, -0.06), at(side * 0.98, 2.72, -0.06), 0.09, OLD_WOOD, PLANKS);
    parts.box(0, -DEEP_M, 0, 0.7, DEEP_M + 0.22, 0.7, STONE, STONES);
    for (const [x, hex] of [[-0.2, 0xc8324a], [0.02, 0xf2c230], [0.22, 0xd7486a]] as const) parts.round(x, 0.27, [[0.07, 0.2], [0.11, 0.32], [0, 0.42]], new Color(hex), PLAIN, 6);
  },
  stoneCross(parts) {
    for (const [i, size] of [1.5, 1.1, 0.75].entries()) parts.box(0, i === 0 ? -DEEP_M : i * 0.24, 0, size, i === 0 ? DEEP_M + 0.24 : 0.24, size, STONE, STONES);
    parts.round(0, 0, [[0.19, 0.7], [0.15, 2.3], [0.24, 2.42], [0.24, 2.5]], STONE, PLASTER, 8);
    crossOn(parts, 2.5, 1.15, 0.8, 0.17, STONE, PLASTER);
  },
  shrine(parts, some) {
    const wall = some < 0.4 ? WHITE : some < 0.7 ? new Color(0xe3b877) : new Color(0xd99a78);
    parts.box(0, -DEEP_M, 0, 1.25, DEEP_M + 0.35, 1.15, STONE, STONES);
    parts.box(0, 0.35, 0, 1, 1.75, 0.9, wall, PLASTER);
    parts.gable(2.1, 0, 1.15, 0.45, 1.1, new Color(0xa9593c), wall);
    // The niche, blue inside, with a small figure, flowers and a candle.
    parts.box(0, 1.05, 0.44, 0.62, 0.85, 0.06, CREAM, PLASTER);
    parts.box(0, 1.1, 0.45, 0.5, 0.74, 0.06, new Color(0x3a6fa5));
    parts.round(0, 0.49, [[0.1, 1.12], [0.08, 1.4], [0.045, 1.5]], WHITE, PLAIN, 8);
    parts.round(0, 0.49, [[0.04, 1.5], [0.055, 1.56], [0, 1.62]], new Color(0xd8a684), PLAIN, 8);
    for (const [x, hex] of [[-0.18, 0xc8324a], [0.18, 0xf0cf4a]] as const) parts.round(x, 0.5, [[0.03, 1.12], [0.08, 1.24], [0, 1.31]], new Color(hex), PLAIN, 6);
    parts.box(0.1, 1.12, 0.52, 0.03, 0.08, 0.03, bright(0xffb84a, 3));
    crossOn(parts, 2.5, 0.45, 0.28, 0.05, DARK, PLAIN);
  },
  vending(parts, some) {
    for (const [i, x] of [-0.58, 0.58].entries()) {
      const shell = new Color(some < 0.5 === (i === 0) ? 0xc3232c : 0xe9edf0);
      parts.box(x, -DEEP_M, 0, 1.1, DEEP_M + 0.06, 0.8, STONE);
      parts.box(x, 0.06, 0, 1.06, 1.84, 0.74, shell);
      parts.box(x, 0.82, 0.37, 0.92, 0.98, 0.03, bright(0xeaf4ff, 1.5)); // the lit window
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 7; k++) {
          const color = paint(0x2c7d46, 0xd33a2c, 0x2b62b5, 0xf0b92a, 0x6b3d22, 0xf3f3ee, 0x8a3f9c)[(k * 3 + row * 2 + i) % 7]!;
          parts.round(x - 0.39 + k * 0.13, 0.41, [[0.042, 0.88 + row * 0.31], [0.042, 1.04 + row * 0.31], [0.018, 1.1 + row * 0.31], [0, 1.11 + row * 0.31]], color, PLAIN, 6);
        }
        parts.box(x, 0.85 + row * 0.31, 0.4, 0.9, 0.025, 0.05, shell);
      }
      parts.box(x - 0.1, 0.22, 0.37, 0.6, 0.24, 0.03, DARK);
      parts.box(x + 0.38, 0.5, 0.37, 0.14, 0.24, 0.03, STEEL);
    }
  },
  torii(parts) {
    const [red, black] = paint(0xc23b22, 0x1e1c1b) as [Color, Color];
    for (const side of [-1, 1]) {
      parts.round(side * 1.75, 0, [[0.34, -DEEP_M], [0.34, 0.45]], black, PLAIN, 14);
      parts.round(side * 1.75, 0, [[0.24, 0.45], [0.21, 4.35]], red, PLAIN, 14);
      // The two beams on top bend up at their ends.
      for (const [y, thick, color] of [[4.47, 0.3, red], [4.72, 0.24, black]] as const) {
        const line = [[0, 0], [1.5, 0.02], [2.3, 0.1], [2.95, 0.28]].map(([x, up]) => at(side * x!, y + up!, 0));
        for (let k = 1; k < line.length; k++) parts.beam(line[k - 1]!, line[k]!, thick, color);
      }
    }
    parts.box(0, 3.45, 0, 4.5, 0.3, 0.2, red);
    parts.box(0, 3.75, 0, 0.3, 0.6, 0.16, red);
    // A rope of straw with white paper on it.
    for (const side of [-1, 1]) parts.beam(at(0, 2.98, 0.08), at(side * 1.55, 3.3, 0.08), 0.13, new Color(0xcdb477));
    for (const x of [-0.9, -0.3, 0.3, 0.9]) parts.box(x, 2.55 + 0.2 * Math.abs(x), 0.1, 0.14, 0.42, 0.02, WHITE);
  },
  windmill(parts) {
    const [green, thatch] = paint(0x24513a, 0x6a5a44) as [Color, Color];
    parts.round(0, 0, [[3.9, -DEEP_M], [3.7, 3.4]], new Color(0x94553c), WALLS.brick + NO_WINDOWS, 8);
    parts.round(0, 0, [[4.9, 3.3], [4.9, 3.45], [3.5, 3.45]], OLD_WOOD, PLANKS, 16); // the walk around it
    for (let i = 0; i < 16; i++) {
      const [x, z] = [4.8 * Math.sin((i * Math.PI) / 8), 4.8 * Math.cos((i * Math.PI) / 8)];
      const next = at(4.8 * Math.sin(((i + 1) * Math.PI) / 8), 4.35, 4.8 * Math.cos(((i + 1) * Math.PI) / 8));
      parts.box(x, 3.45, z, 0.09, 0.95, 0.09, WHITE);
      parts.beam(at(x, 4.35, z), next, 0.09, WHITE);
      parts.beam(at(x * 0.74, 1.9, z * 0.74), at(x, 3.3, z), 0.13, OLD_WOOD);
    }
    parts.round(0, 0, [[3.5, 3.45], [2.15, 10.6]], thatch, PLANKS, 8);
    parts.round(0, 0, [[2.35, 10.6], [2.35, 11.1], [1.5, 12.5], [0, 13]], green, PLANKS, 8);
    parts.box(0, 11.1, 2, 0.5, 0.5, 2, green);
    for (const [y, out] of [[5.2, 3.05], [7.6, 2.55]] as const) parts.box(0, y, out, 0.75, 1, 0.3, WHITE);
    parts.box(0, 0, 3.5, 1.5, 2.3, 0.55, green, PLANKS);
    sails(parts, 11.3, 3.25, 10.4, new Color(0xd9cfb4), new Color(0x5b3a26));
  },
  whiteMill(parts) {
    parts.round(0, 0, [[3.1, -DEEP_M], [2.95, 7]], WHITE, PLASTER, 20);
    parts.round(0, 0, [[3.12, 0], [3.1, 0.8], [2.95, 0.82]], new Color(0x3c64a0), PLASTER, 20);
    parts.round(0, 0, [[3.35, 6.95], [3.35, 7.1], [0, 9.6]], new Color(0x4d4640), PLANKS, 20);
    parts.box(0, 0, 2.9, 1.1, 2.1, 0.45, new Color(0x3c64a0), PLANKS);
    for (const x of [-1, 1]) parts.box(x, 4.9, 2.68, 0.45, 0.45, 0.3, DARK);
    parts.box(0, 7.5, 2.4, 0.35, 0.35, 2.4, WOOD);
    sails(parts, 7.7, 3.6, 6.6, new Color(0xe9e2cf), WOOD);
  },
  fountain(parts) {
    const water = new Color(0x3f6f80);
    parts.round(0, 0, [[1.5, -DEEP_M], [1.5, 0.12], [1.3, 0.12], [1.35, 0.68], [1.42, 0.72], [1.42, 0.8], [1.2, 0.8], [1.18, 0.66]], STONE, STONES, 8);
    parts.round(0, 0, [[1.2, 0.68], [0, 0.681]], water, PLAIN, 8);
    parts.round(0, 0, [[0.3, 0.6], [0.3, 1.5], [0.38, 1.58], [0.38, 1.7], [0.2, 1.78], [0.26, 1.98], [0.14, 2.2], [0, 2.24]], STONE, PLASTER, 10);
    const light = new Color(0xcfe4ec);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      parts.beam(at(x * 0.28, 1.36, z * 0.28), at(x * 0.55, 1.34, z * 0.55), 0.05, DARK);
      parts.beam(at(x * 0.55, 1.33, z * 0.55), at(x * 0.72, 1.1, z * 0.72), 0.03, light);
      parts.beam(at(x * 0.72, 1.1, z * 0.72), at(x * 0.8, 0.68, z * 0.8), 0.03, light);
    }
  },
  maypole(parts) {
    const [blue, green] = paint(0x2a6fbb, 0x2f5a32) as [Color, Color];
    parts.box(0, -DEEP_M, 0, 0.9, DEEP_M + 0.5, 0.9, STONE, STONES);
    for (let i = 0; i < 26; i++) parts.round(0, 0, [[0.16 - 0.003 * i, 0.5 + i * 0.5], [0.157 - 0.003 * i, 1 + i * 0.5]], i % 2 ? blue : WHITE, PLAIN, 10);
    // Two wreaths, and a small fir on top.
    for (const [y, radius] of [[8.5, 0.95], [11, 0.65]] as const) {
      for (let k = 0; k < 14; k++) {
        const on = (step: number) => at(radius * Math.sin((step * Math.PI) / 7), y, radius * Math.cos((step * Math.PI) / 7));
        parts.beam(on(k), on(k + 1), 0.2, green);
        if (k % 3 === 0) parts.beam(on(k), at(0, y + 1, 0), 0.03, k % 2 ? blue : WHITE);
      }
    }
    // Signs of the trades, which are shields here.
    for (const [y, wide] of [[4.4, 1], [5.5, 0.85], [6.6, 0.7]] as const) {
      parts.beam(at(-wide, y, 0), at(wide, y, 0), 0.06, DARK);
      for (const [k, x] of [-wide, wide].entries()) parts.box(x, y + 0.04, 0, 0.42, 0.52, 0.05, k ? new Color(0xc23b2c) : GOLD);
    }
    for (const [y, radius] of [[13.4, 0.6], [13.9, 0.48], [14.4, 0.32]] as const) parts.round(0, 0, [[radius, y], [0, y + 0.85]], green, PLAIN, 9);
  },
  mailboxes(parts, some) {
    const colors = paint(0x3d6b4b, 0xb63a2e, 0x4a5a68, 0xe7e3d6);
    const count = 2 + Math.floor(some * 3);
    const wide = count * 0.42;
    for (const side of [-1, 1]) parts.box(side * (wide / 2 - 0.1), -DEEP_M, 0, 0.1, DEEP_M + 1.05, 0.1, OLD_WOOD, PLANKS);
    parts.box(0, 1.02, 0, wide + 0.1, 0.07, 0.5, OLD_WOOD, PLANKS);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.42;
      const color = colors[(i + Math.floor(some * 9)) % 4]!;
      parts.box(x, 1.09, 0, 0.27, 0.16, 0.52, color);
      // A round top.
      const arc = [0, 1, 2, 3, 4, 5, 6].map((k) => [x + 0.135 * Math.cos((k * Math.PI) / 6), 1.25 + 0.135 * Math.sin((k * Math.PI) / 6)] as const);
      for (let k = 1; k < arc.length; k++) parts.face([at(...arc[k - 1]!, 0.26), at(...arc[k - 1]!, -0.26), at(...arc[k]!, -0.26), at(...arc[k]!, 0.26)], color);
      for (const z of [0.26, -0.26]) parts.face((z > 0 ? arc : [...arc].reverse()).map(([px, py]) => at(px, py, z)), color);
      if (i % 2 === 0) parts.box(x + 0.15, 1.2, -0.05, 0.02, 0.24, 0.05, new Color(0xd23a2a)); // the little flag
    }
  },
  windPump(parts) {
    const top = 9;
    const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => (y: number) => { const wide = 1.15 - 0.105 * y; return at(x! * wide, y, z! * wide); });
    legs.forEach((leg, i) => {
      const next = legs[(i + 1) % 4]!;
      parts.beam(leg(-DEEP_M), leg(top), 0.09, STEEL);
      for (let y = 0.2; y < top - 1; y += 2.1) {
        parts.beam(leg(y + 2.1), next(y + 2.1), 0.05, STEEL);
        parts.beam(leg(y), next(y + 2.1), 0.035, STEEL);
      }
    });
    const hub = at(0, top + 0.35, 0.55);
    const blades = 18;
    for (let i = 0; i < blades; i++) {
      const on = (radius: number, step: number, z: number) => at(hub.x + radius * Math.sin((step / blades) * 2 * Math.PI), hub.y + radius * Math.cos((step / blades) * 2 * Math.PI), hub.z + z);
      const blade = [on(0.5, i, 0.05), on(1.55, i, 0.08), on(1.55, i + 0.72, -0.08), on(0.5, i + 0.72, -0.05)];
      parts.face(blade, STEEL);
      parts.face([...blade].reverse(), STEEL);
      parts.beam(on(1.05, i, -0.03), on(1.05, i + 1, -0.03), 0.03, STEEL);
      if (i % 3 === 0) parts.beam(hub, on(1.5, i, 0), 0.03, STEEL);
    }
    parts.beam(at(0, top + 0.35, 0.6), at(0, top + 0.35, -1.5), 0.1, DARK);
    const tail = [at(0, top + 0.05, -1.3), at(0, top - 0.1, -2.5), at(0, top + 0.9, -2.5), at(0, top + 0.65, -1.3)];
    parts.face(tail, new Color(0xb44a35));
    parts.face([...tail].reverse(), new Color(0xb44a35));
    parts.beam(at(0, 0, 0), at(0, top, 0), 0.04, DARK);
    // Its tank, for the animals.
    parts.round(2, 1.3, [[0.95, -DEEP_M], [0.95, 0.95], [0.87, 0.95], [0.87, 0.8]], STEEL, METAL, 16);
    parts.round(2, 1.3, [[0.88, 0.82], [0, 0.821]], new Color(0x3f6f80), PLAIN, 16);
  },
  cairn(parts, some) {
    let y = -DEEP_M;
    for (let i = 0; i < 7; i++) {
      const [size, high] = [0.95 - i * 0.12, i === 0 ? DEEP_M + 0.3 : 0.27 - 0.012 * i];
      const [x, z] = [0.1 * Math.sin(i * 2.3 + some * 9), 0.1 * Math.cos(i * 3.1 + some * 7)];
      parts.round(x, z, [[size * 0.9, y], [size, y + high * 0.5], [size * 0.82, y + high], [0, y + high + 0.01]], i % 2 ? STONE : DARK_STONE, ROUGH_WALL, 7);
      y += high;
    }
  },
  stoneHut(parts) {
    const stone = new Color(0xc9bb9c);
    parts.round(0, 0, [[2.55, -DEEP_M], [2.4, 1.5], [2.1, 2.3], [1.55, 3.1], [0.85, 3.75], [0.35, 4], [0, 4.05]], stone, ROUGH_WALL, 20);
    parts.box(0, 0, 2.22, 1.5, 2, 0.5, stone, ROUGH_WALL);
    parts.box(0, 0, 2.3, 0.85, 1.6, 0.4, new Color(0x17130f));
    parts.box(0, 1.6, 2.3, 1.3, 0.22, 0.5, STONE, PLASTER);
  },
  fruitStand(parts, some) {
    const cloth = paint(0xd2452f, 0x2f7fb5, 0x3c8d4a)[Math.floor(some * 3)]!;
    for (const x of [-1.35, 1.35]) for (const z of [-0.75, 0.75]) parts.box(x, -DEEP_M, z, 0.09, DEEP_M + (z > 0 ? 2.15 : 2.55), 0.09, WOOD, PLANKS);
    for (let i = 0; i < 8; i++) {
      const [left, right, color] = [-1.6 + i * 0.4, -1.2 + i * 0.4, i % 2 ? WHITE : cloth];
      parts.face([at(left, 2.1, 1.05), at(right, 2.1, 1.05), at(right, 2.6, -0.95), at(left, 2.6, -0.95)], color);
      parts.face([at(right, 2.08, 1.05), at(left, 2.08, 1.05), at(left, 2.58, -0.95), at(right, 2.58, -0.95)], color);
      parts.face([at(left, 1.88, 1.06), at(right, 1.88, 1.06), at(right, 2.1, 1.05), at(left, 2.1, 1.05)], color);
    }
    parts.box(0, 0, 0.35, 2.7, 0.8, 0.9, OLD_WOOD, PLANKS);
    const fruit = paint(0xf0a22a, 0xd8432f, 0xf2d13c, 0x5e9a3a, 0xe8792a);
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 13; k++) {
        const [x, z, y] = [-1.2 + k * 0.2, 0.68 - row * 0.28, 0.8 + row * 0.1];
        parts.round(x, z, [[0, y], [0.08, y + 0.06], [0.08, y + 0.11], [0, y + 0.18]], fruit[(Math.floor(k / 3) + row) % 5]!, PLAIN, 7);
      }
    }
    parts.box(0, 0.8, 0.28, 2.6, 0.1, 0.5, OLD_WOOD, PLANKS);
  },
  hydrant(parts, some) {
    const color = some < 0.6 ? new Color(0xc4281f) : new Color(0xe8b520);
    parts.round(0, 0, [[0.2, -DEEP_M], [0.2, 0.06], [0.13, 0.08], [0.13, 0.55], [0.18, 0.56], [0.18, 0.6], [0.14, 0.7], [0.05, 0.77], [0.05, 0.83], [0, 0.84]], color, PLAIN, 22);
    for (const side of [-1, 1]) parts.beam(at(side * 0.1, 0.42, 0), at(side * 0.2, 0.42, 0), 0.1, STEEL);
    parts.beam(at(0, 0.38, 0.1), at(0, 0.38, 0.19), 0.13, STEEL);
  },
};

// All their hair takes a while to make, so there are only a few herds, which are made before the ride.
const HERDS = 4;
const herds = new Map<number, BufferGeometry>();

/** `some`, from 0 to 1, decides on small differences, such as its colour. */
export function sightShape(kind: SightKind, some: number): BufferGeometry {
  if (kind === "highlandCows") {
    const which = Math.floor(some * HERDS);
    const herd = herds.get(which) ?? highlandCows((which + 0.45) / HERDS);
    herds.set(which, herd);
    return herd;
  }
  const parts = new Parts();
  MODELS[kind](parts, some);
  return parts.build();
}
