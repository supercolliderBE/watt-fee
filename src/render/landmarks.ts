// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, FrontSide, Group, Mesh, Vector3, type BufferGeometry } from "three";
import type { Landmark, LandmarkKind } from "../world/landmarks.ts";
import type { HousePhotos } from "./house-photos.ts";
import { METAL, NO_SHUTTERS, NO_WINDOWS, PLAIN, PLANKS, STONES, TILES, WALLS, COLUMN_M } from "./made-of.ts";
import { builtMaterial } from "./roadside.ts";
import { Parts, sails } from "./sights.ts";

// Famous buildings, at their real size and built from simple shapes. The front looks along z, and x is to its right as
// seen from inside. They are in our own drawing style, without names or emblems.

const FOOT_M = 9; // below the ground, because that is hardly ever level
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const c = (hex: number) => new Color(hex);
const [SLATE, DARK, GLASS, GOLD, WHITE, COPPER, RED_TILE, STEEL] = [0x4f565e, 0x24262a, 0x2c3844, 0xd0a33a, 0xf1efe8, 0x6f9d8a, 0xa4543a, 0x8d969b].map(c) as [Color, Color, Color, Color, Color, Color, Color, Color];
const [ROUGH, SMOOTH, BRICK] = [WALLS.stone + NO_WINDOWS, WALLS.plaster + NO_WINDOWS, WALLS.brick + NO_WINDOWS];

class Model extends Parts {
  /** A building with rows of windows in all its walls. */
  hall(x: number, y: number, z: number, long: number, high: number, deep: number, color: Color, made: number = WALLS.plaster): void {
    for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const corner = (side: number, up: number) => at(x + ((a + side * b) * long) / 2, y + up, z + ((b - side * a) * deep) / 2);
      const wide = a === 0 ? long : deep;
      this.face([corner(-1, 0), corner(1, 0), corner(1, high), corner(-1, high)], color, made, { count: Math.max(1, Math.round(wide / COLUMN_M)), first: 20 * (NO_SHUTTERS + 7) });
    }
    this.box(x, y + high - 0.3, z, long + 0.5, 0.6, deep + 0.5, color, SMOOTH);
  }

  /** A block that goes on into the ground. */
  block(x: number, z: number, long: number, high: number, deep: number, color: Color, made = SMOOTH): void {
    this.box(x, -FOOT_M, z, long, high + FOOT_M, deep, color, made);
  }

  /** Four slopes that meet in a point. */
  point(x: number, y: number, z: number, long: number, high: number, deep: number, color: Color, made = TILES): void {
    const around = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
    around.forEach(([a, b], i) => {
      const [d, e] = around[(i + 1) % 4]!;
      this.face([at(x + (a * long) / 2, y, z + (b * deep) / 2), at(x + (d * long) / 2, y, z + (e * deep) / 2), at(x, y + high, z)], color, made);
    });
  }

  /** A roof with its ridge along x. */
  ridge(x: number, y: number, z: number, long: number, high: number, deep: number, color: Color, wall: Color, made = TILES): void {
    for (const side of [1, -1]) {
      const on = (a: number, up: number, out: number) => at(x + (side * a * long) / 2, y + up, z + side * out * (deep / 2 + 0.3));
      this.face([on(-1, 0, 1), on(1, 0, 1), on(1, high, 0), on(-1, high, 0)], color, made);
      this.face([at(x + (side * long) / 2, y, z + (side * deep) / 2), at(x + (side * long) / 2, y, z - (side * deep) / 2), at(x + (side * long) / 2, y + high, z)], wall, SMOOTH);
    }
  }

  dome(x: number, y: number, z: number, radius: number, high: number, color: Color, made = PLAIN, sides = 16): void {
    this.round(x, z, [0, 0.2, 0.4, 0.6, 0.78, 0.92, 1].map((part) => [radius * Math.sqrt(1 - part ** 2), y + part * high] as const), color, made, sides);
  }

  /** Teeth along the top of a wall around a rectangle. */
  teeth(x: number, y: number, z: number, long: number, deep: number, color: Color, size = 1, made = ROUGH): void {
    for (const [wide, other, isX] of [[long, deep, true], [deep, long, false]] as const) {
      const count = Math.max(2, Math.round(wide / (size * 2)));
      for (let i = 0; i <= count; i++) for (const side of [-1, 1]) {
        const [a, b] = [(i / count - 0.5) * (wide - size * 0.6), side * (other / 2 - size * 0.3)];
        this.box(x + (isX ? a : b), y, z + (isX ? b : a), isX ? size : size * 0.6, size * 1.2, isX ? size * 0.6 : size, color, made);
      }
    }
  }

  /** A dark opening with a pointed or round top, on a wall that looks along z (`side` 1 or -1) or along x. */
  window(x: number, y: number, z: number, wide: number, high: number, along: "x" | "z", side: number, color = GLASS, isPointed = true): void {
    const tops: readonly (readonly [number, number])[] = isPointed ? [[1, 0.72], [0.6, 0.9], [0, 1]] : [[1, 0.75], [0.7, 0.93], [0, 1]];
    const outline = [[-1, 0], [1, 0], ...tops, ...tops.slice(0, -1).reverse().map(([a, b]) => [-a, b] as const)] as const;
    this.face(outline.map(([a, b]) => (along === "z" ? at(x + (side * a * wide) / 2, y + b * high, z + side * 0.08) : at(x + side * 0.08, y + b * high, z - (side * a * wide) / 2))), color);
  }

  /** A wall with an arch that one can look through. The opening goes along z. */
  portal(x: number, y: number, z: number, wide: number, high: number, deep: number, openM: number, openHighM: number, color: Color, made = SMOOTH): void {
    const half = openM / 2;
    const springM = Math.max(0, openHighM - half);
    const pier = (wide - openM) / 2;
    for (const side of [-1, 1]) this.box(x + side * (half + pier / 2), y, z, pier, high, deep, color, made);
    const STEPS = 10;
    const curve = (k: number) => [x - half * Math.cos((k / STEPS) * Math.PI), y + springM + half * Math.sin((k / STEPS) * Math.PI)] as const;
    for (let k = 0; k < STEPS; k++) {
      const [[a, low], [b, next]] = [curve(k), curve(k + 1)];
      const [front, back] = [z + deep / 2, z - deep / 2];
      this.face([at(a, low, front), at(b, next, front), at(b, y + high, front), at(a, y + high, front)], color, made);
      this.face([at(b, next, back), at(a, low, back), at(a, y + high, back), at(b, y + high, back)], color, made);
      this.face([at(b, next, front), at(a, low, front), at(a, low, back), at(b, next, back)], color, made);
    }
    this.face([at(x - half, y + high, z + deep / 2), at(x + half, y + high, z + deep / 2), at(x + half, y + high, z - deep / 2), at(x - half, y + high, z - deep / 2)], color, made);
  }

  /** Steps down to the front. */
  stairs(x: number, z: number, wide: number, high: number, deep: number, color: Color): void {
    const count = Math.max(3, Math.round(high / 0.8));
    for (let i = 0; i < count; i++) this.block(x, z + (deep * (i + 0.5)) / count, wide, high * (1 - (i + 0.5) / count), deep / count, color, STONES);
  }

  /** A figure of a person who stands. */
  figure(x: number, y: number, z: number, high: number, color: Color): void {
    this.round(x, z, [[0.17, 0], [0.13, 0.35], [0.15, 0.62], [0.19, 0.8], [0.06, 0.85], [0.07, 0.88], [0.08, 0.94], [0, 1]].map(([r, h]) => [r! * high, y + h! * high] as const), color, PLAIN, 10);
  }

  cross(x: number, y: number, z: number, high: number, color: Color): void {
    this.box(x, y, z, high * 0.14, high, high * 0.14, color);
    this.box(x, y + high * 0.6, z, high * 0.62, high * 0.14, high * 0.13, color);
  }

  /** A wire or cable, as a thin beam. */
  wire(points: Vector3[], wide: number, color: Color): void {
    for (let i = 1; i < points.length; i++) this.beam(points[i - 1]!, points[i]!, wide, color);
  }
}

/** Walls and towers round a yard, on a rock. */
interface Castle {
  wall: Color;
  made?: number;
  /** Without a colour, towers have teeth. */
  roof?: Color;
  sizeM: number;
  keep: { highM: number; wideM: number; isRound?: boolean; roof?: Color };
  houseM?: number;
  isRuin?: boolean;
}

function castle(m: Model, { wall, made = ROUGH, roof, sizeM, keep, houseM = 13, isRuin }: Castle): void {
  const half = sizeM / 2;
  // The walls around it.
  const wallM = isRuin ? 5 : 7;
  for (const side of [-1, 1]) {
    m.block(0, side * half * 0.72, sizeM, wallM, 1.6, wall, made);
    m.block(side * half, 0, 1.6, wallM, sizeM * 0.72, wall, made);
  }
  m.teeth(0, wallM, 0, sizeM + 1.6, sizeM * 0.72 + 1.6, wall, 1.1, made);
  for (const [a, b, high] of [[-1, 1, 12], [1, 1, 14], [1, -1, 11], [-1, -1, 13]] as const) {
    if (isRuin && high < 12) continue;
    const [x, z, radius] = [a * half, b * half * 0.72, sizeM * 0.055 + 0.8];
    m.round(x, z, [[radius, -FOOT_M], [radius, high], [radius + 0.4, high], [radius + 0.4, high + 1.5], [0, high + 1.5]], wall, made, 12);
    if (roof) m.round(x, z, [[radius + 0.8, high + 1.5], [0, high + 1.5 + radius * 2.4]], roof, TILES, 12);
    else m.teeth(x, high + 1.5, z, radius * 1.7, radius * 1.7, wall, 0.8, made);
  }
  // The house of the lord, and the highest tower.
  const [long, deep] = [sizeM * 0.56, sizeM * 0.3];
  m.block(sizeM * 0.13, -sizeM * 0.12, long, isRuin ? 8 : 1, deep, wall, made);
  if (!isRuin) {
    m.hall(sizeM * 0.13, 1, -sizeM * 0.12, long, houseM, deep, wall, made - NO_WINDOWS);
    if (roof) m.ridge(sizeM * 0.13, houseM + 1, -sizeM * 0.12, long, deep * 0.75, deep, roof, wall);
    else m.teeth(sizeM * 0.13, houseM + 1, -sizeM * 0.12, long, deep, wall, 1.1, made);
  } else for (const x of [-0.3, 0, 0.3]) for (const side of [-1, 1]) m.window(sizeM * 0.13 + x * long, 3, -sizeM * 0.12 + side * (deep / 2), 1.8, 3.4, "z", side, DARK);
  const [x, z, wide, high] = [-sizeM * 0.24, sizeM * 0.05, keep.wideM, keep.highM];
  if (keep.isRound) m.round(x, z, [[wide / 2, -FOOT_M], [wide / 2, high - 3], [wide / 2 + 0.6, high - 2.4], [wide / 2 + 0.6, high], [0, high]], wall, made, 16);
  else {
    m.block(x, z, wide, high, wide, wall, made);
    m.box(x, high - 2.4, z, wide + 1, 2.4, wide + 1, wall, made);
  }
  for (const y of [0.35, 0.6, 0.8]) m.window(x, high * y, z + wide / 2, 0.8, 1.9, "z", 1, DARK);
  if (keep.roof) m.point(x, high, z, wide + 1.6, wide * 1.1, wide + 1.6, keep.roof);
  else m.teeth(x, high, z, wide * (keep.isRound ? 0.9 : 1.1), wide * (keep.isRound ? 0.9 : 1.1), wall, 1, made);
}

/** A church from the time before pointed arches: two towers at each end, and a dome over the middle. */
function imperialChurch(m: Model, long: number, stone: Color, roof: Color, towerM: number, frontDome: boolean): void {
  const [front, back] = [long / 2, -long / 2];
  m.block(0, 0, 17, 32, long * 0.84, stone);
  m.gable(32, 0, 17, 11, long * 0.84, roof, stone);
  for (const side of [-1, 1]) {
    m.block(side * 13.5, 0, 11, 15, long * 0.72, stone);
    for (let i = 0; i < 9; i++) for (const [x, y, high] of [[19, 5, 6], [8.5, 20, 7]] as const) m.window(side * x, y, (i / 8 - 0.5) * long * 0.62, 2.2, high, "x", side, GLASS, false);
  }
  m.block(0, back + long * 0.27, 46, 30, 15, stone); // across the nave
  m.ridge(0, 30, back + long * 0.27, 46, 10, 15, roof, stone);
  m.round(0, back + long * 0.1, [[9, -FOOT_M], [9, 24], [9.6, 24.4], [0, 32]], stone, SMOOTH, 14);
  for (const [z, wide, high] of [[front - 14, 12, frontDome ? 40 : 0], [back + long * 0.27, 15, 44]] as const) {
    if (high === 0) continue;
    m.round(0, z, [[wide * 0.56, 30], [wide * 0.56, high + 5], [wide * 0.62, high + 5.4]], stone, SMOOTH, 8);
    m.round(0, z, [[wide * 0.64, high + 5.4], [wide * 0.5, high + 10], [0, high + 15]], roof, TILES, 8);
  }
  for (const z of [front - (frontDome ? 12 : 4), back + long * 0.15]) for (const side of [-1, 1]) {
    m.block(side * 12.5, z, 7.4, towerM * 0.78, 7.4, stone);
    for (const y of [0.45, 0.58, 0.69]) for (const [dx, dz, along, s] of [[0, 3.7, "z", 1], [0, -3.7, "z", -1], [3.7, 0, "x", 1], [-3.7, 0, "x", -1]] as const) m.window(side * 12.5 + dx, towerM * y, z + dz, 3.4, 4.4, along, s, DARK, false);
    m.point(side * 12.5, towerM * 0.78, z, 7.8, towerM * 0.22, 7.8, roof);
  }
  m.block(0, front - 4, 32, 30, 8, stone);
  m.gable(30, front - 4, 20, 9, 8, roof, stone);
  m.window(0, 0, front, 6, 11, "z", 1, DARK, false);
  for (const side of [-1, 1]) m.window(side * 9, 0, front, 3.6, 7, "z", 1, DARK, false);
}

/** A mast with rings of red and white. */
function mast(m: Model, x: number, y: number, z: number, high: number, wide: number, isStriped = true): void {
  const parts = Math.max(3, Math.round(high / 7));
  for (let i = 0; i < parts; i++) {
    const on = (k: number) => [wide * (1 - (0.75 * k) / parts), y + (high * k) / parts] as const;
    m.round(x, z, [on(i), on(i + 1)], !isStriped ? STEEL : i % 2 ? WHITE : c(0xc23a2c), PLAIN, 8);
  }
}

/** A bridge that hangs: cables from tower to tower, and wires down to the road on it. */
function hangingBridge(m: Model, { towersM, highM, deckM, endM, color }: { towersM: number; highM: number; deckM: number; endM: number; color: Color }): void {
  m.box(0, deckM - 9, 0, 2 * endM, 2, 21, color);
  m.box(0, deckM - 1, 0, 2 * endM, 1.4, 23, c(0x77797a));
  const parts = Math.round(endM / 11);
  for (const side of [-1, 1]) {
    for (let i = -parts; i < parts; i++) m.beam(at((i * endM) / parts, i % 2 ? deckM - 1 : deckM - 8, side * 10.5), at(((i + 1) * endM) / parts, i % 2 ? deckM - 8 : deckM - 1, side * 10.5), 0.9, color);
    for (const x of [-towersM, towersM]) {
      m.beam(at(x, -FOOT_M, side * 15), at(x, highM, side * 11), 6, color);
      for (const [low, high] of [[deckM + 8, deckM + 45], [deckM + 50, highM - 6]] as const) m.beam(at(x, low, -side * 12), at(x, high, side * 12), 2.4, color);
      m.block(x, 0, 24, 7, 48, c(0xb9b3a6));
    }
    const sag = (x: number) => (Math.abs(x) <= towersM ? deckM + 4 + (highM - deckM - 4) * (x / towersM) ** 2 : highM - ((highM - deckM) * (Math.abs(x) - towersM)) / (0.96 * towersM));
    const reach = towersM * 1.95;
    const points = Array.from({ length: 65 }, (_, i) => ((i / 32) - 1) * reach).map((x) => at(x, sag(x), side * 11));
    m.wire(points, 1.1, color);
    for (const point of points) if (point.y > deckM + 3) m.beam(at(point.x, deckM, point.z), point, 0.25, color);
  }
  for (const side of [-1, 1]) for (let x = towersM * 1.95; x <= endM; x += 75) for (const z of [-8, 8]) m.block(side * x, z, 5, deckM - 9, 4, c(0xb9b3a6));
}

const MODELS: Record<LandmarkKind, (m: Model) => void> = {
  sagradaFamilia(m) {
    const [stone, pale, old] = [c(0xcdb48c), c(0xddcba8), c(0xa98f6c)];
    /** A tower that gets slowly thinner, with openings all the way up and a coloured top. */
    const tower = (x: number, z: number, radius: number, high: number, color: Color, top: Color) => {
      m.round(x, z, [[radius, -FOOT_M], [radius, high * 0.3], [radius * 0.93, high * 0.55], [radius * 0.72, high * 0.75], [radius * 0.45, high * 0.88], [radius * 0.25, high * 0.94]], color, SMOOTH, 12);
      m.round(x, z, [[radius * 0.25, high * 0.94], [radius * 0.38, high * 0.955], [radius * 0.2, high * 0.975], [radius * 0.3, high * 0.985], [0, high]], top, PLAIN, 8);
      for (let y = 0.34; y < 0.86; y += 0.045) for (let k = 0; k < 6; k++) {
        const [turn, far] = [((k + 0.5) / 6) * 2 * Math.PI, radius * (y < 0.55 ? 0.97 : 0.97 - (y - 0.55) * 1.35)];
        m.box(x + far * Math.sin(turn), high * y, z + far * Math.cos(turn), radius * 0.28, high * 0.028, radius * 0.28, DARK);
      }
    };
    m.block(0, 0, 44, 30, 92, stone);
    m.box(0, 30, 0, 24, 18, 90, pale, SMOOTH);
    m.gable(48, 0, 24, 9, 90, pale, pale, PLAIN);
    m.block(0, -12, 62, 42, 26, stone);
    m.ridge(0, 42, -12, 62, 11, 26, pale, pale, PLAIN);
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const z = (i / 8 - 0.5) * 80;
      m.window(side * 22, 5, z, 5, 19, "x", side);
      m.window(side * 12, 31, z, 4.5, 14, "x", side);
      m.round(side * 21, z + 5, [[1.5, 28], [1.5, 36], [0, 42]], i % 2 ? c(0xc8783c) : c(0x9aa35a), PLAIN, 6);
    }
    // The two finished fronts, on both sides: four towers each, over three deep porches.
    for (const side of [-1, 1]) {
      const color = side > 0 ? old : stone;
      [-15.5, -5.5, 5.5, 15.5].forEach((z, i) => tower(side * 33, z - 12, 4.3, i === 1 || i === 2 ? 107 : 98, color, i % 2 ? c(0xd8b13a) : c(0xb8433a)));
      m.block(side * 36, -12, 10, 20, 40, color, ROUGH);
      for (const [z, high] of [[-12, 30], [-25, 20], [1, 20]] as const) {
        m.point(side * 37, high - 12, z, 9, high, 12, color, ROUGH);
        m.window(side * 41, 0, z, 6, high * 0.55, "x", side, DARK);
      }
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) tower(a * 12, -12 + b * 13, 5.6, 135, pale, WHITE);
    tower(0, -40, 6.5, 138, pale, c(0xe8eef2));
    tower(0, -12, 8.5, 163, pale, WHITE);
    m.cross(0, 161, -12, 15, WHITE);
  },
  gloriesTower(m) {
    const [red, violet, blue] = [c(0xb5483f), c(0x6b5a86), c(0x4d7ea8)];
    for (let i = 0; i < 24; i++) {
      const on = (k: number) => [19.3 * Math.sqrt(1 - Math.min(1, Math.max(0, (k / 24 - 0.42) / 0.58)) ** 2.3), (145 * k) / 24] as const;
      const part = i / 24;
      const color = part < 0.3 ? red.clone().lerp(violet, part / 0.3) : violet.clone().lerp(blue, Math.min(1, (part - 0.3) / 0.35));
      m.round(0, 0, [i === 0 ? [19.3, -FOOT_M] : on(i), on(i + 1)], color.multiplyScalar(i % 2 ? 1 : 0.9), i < 23 ? WALLS.plaster : PLAIN, 28);
    }
  },
  columbus(m) {
    m.round(0, 0, [[12, -FOOT_M], [12, 1], [9, 1], [9, 3], [5.5, 3], [5.5, 10], [6.2, 10.5], [3.4, 12], [3.4, 15]], c(0xb9ad97), STONES, 8);
    m.round(0, 0, [[1.9, 15], [1.6, 44], [2.9, 46.5], [2.9, 47.5], [1.6, 48], [1.7, 50.5], [1, 52]], c(0x6d6a60), PLAIN, 16);
    m.figure(0, 52, 0, 7.2, c(0x5b6a60));
    m.beam(at(0, 57, 0.4), at(0.6, 57.6, 3.4), 0.5, c(0x5b6a60));
  },
  palauNacional(m) {
    const [stone, tile] = [c(0xd3b98e), c(0xb07a55)];
    m.block(0, -14, 140, 3, 100, stone);
    m.hall(0, 3, 0, 132, 18, 34, stone);
    m.ridge(0, 21.3, 0, 132, 5, 34, tile, stone);
    m.hall(0, 3, -40, 110, 16, 50, stone);
    m.block(0, 14, 34, 27, 14, stone);
    for (const x of [-12, -6, 0, 6, 12]) m.window(x, 4, 21, 3.6, 13, "z", 1, DARK, false);
    m.box(0, 21, -6, 32, 14, 32, stone, SMOOTH);
    m.round(0, -6, [[15, 35], [15, 42], [16, 42.5]], stone, SMOOTH, 20);
    m.dome(0, 42, -6, 15, 15, c(0x8d9a94), TILES, 20);
    m.round(0, -6, [[2.2, 56], [2.2, 61], [0, 65]], stone, SMOOTH, 8);
    for (const a of [-1, 1]) for (const [x, z, high] of [[28, -8, 44], [60, 4, 38]] as const) {
      m.block(a * x, z, 9, high, 9, stone);
      for (const [dx, dz, along, s] of [[0, 4.5, "z", 1], [4.5, 0, "x", 1], [-4.5, 0, "x", -1]] as const) m.window(a * x + dx, high - 9, z + dz, 4, 7, along, s, DARK, false);
      m.round(a * x, z, [[4, high], [4, high + 4], [0, high + 10]], stone, SMOOTH, 8);
    }
    m.stairs(0, 36, 50, 3, 16, stone);
  },
  venetianTower(m) {
    const [brick, white] = [c(0xa9583e), c(0xe6dfcd)];
    m.block(0, 0, 8.4, 5, 8.4, white);
    m.box(0, 5, 0, 7.2, 28, 7.2, brick, BRICK);
    m.box(0, 33, 0, 8, 1, 8, white);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * 3.1, 34, b * 3.1, 1, 6, 1, white);
    m.box(0, 34, 0, 4, 6, 4, c(0x6d3a2c), BRICK);
    m.box(0, 40, 0, 8, 1.2, 8, white);
    m.point(0, 41.2, 0, 7.2, 6.5, 7.2, c(0x8f9c92));
  },
  eiffel(m) {
    const iron = c(0x7a5f48);
    /** From the middle to the outside of a leg, and how wide a leg is. */
    const curve: readonly (readonly [up: number, out: number, wide: number])[] = [[0, 62, 25], [14, 54, 22.5], [28, 47, 20], [42, 41, 17.5], [57, 35, 15], [76, 29, 13], [95, 24.5, 11.5], [115, 20.5, 10.5], [140, 16, 9], [170, 12, 8], [200, 9, 7], [235, 6.6, 5.6], [276, 5, 4.6]];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      m.block(a * 50, b * 50, 27, 3.5, 27, c(0xb7ad9b), STONES);
      for (let i = 1; i < curve.length; i++) {
        const corners = [curve[i - 1]!, curve[i]!].map(([up, out, wide]) => [[out, out], [out, out - wide], [out - wide, out - wide], [out - wide, out]].map(([x, z]) => at(a * Math.max(0.3, x!), up, b * Math.max(0.3, z!))));
        const thick = 2.4 - i * 0.12;
        for (let k = 0; k < 4; k++) {
          const [low, high, lowNext, highNext] = [corners[0]![k]!, corners[1]![k]!, corners[0]![(k + 1) % 4]!, corners[1]![(k + 1) % 4]!];
          m.beam(low, high, thick, iron);
          m.beam(low, highNext, thick * 0.5, iron);
          m.beam(lowNext, high, thick * 0.5, iron);
          m.beam(high, highNext, thick * 0.55, iron);
        }
      }
    }
    for (const side of [-1, 1]) for (const turned of [false, true]) {
      // The arches between its feet.
      const points = Array.from({ length: 13 }, (_, i) => { const turn = (i / 12) * Math.PI; const [x, y, z] = [37 * Math.cos(turn), 8 + 31 * Math.sin(turn), side * (49 - 9 * Math.sin(turn))]; return turned ? at(z, y, x) : at(x, y, z); });
      m.wire(points, 1.8, iron);
      m.wire(points.map((p) => p.clone().setY(p.y + 4)), 0.9, iron);
      points.forEach((p) => m.beam(p, p.clone().setY(p.y + 4), 0.6, iron));
    }
    for (const [y, wide, high] of [[55, 73, 5], [113, 43, 4.5], [274, 14, 5]] as const) {
      for (const side of [-1, 1]) for (const turned of [false, true]) {
        const [x, z, long, deep] = turned ? [side * wide * 0.42, 0, wide * 0.16, wide] : [0, side * wide * 0.42, wide, wide * 0.16];
        m.box(x, y, z, long, high, deep, iron.clone().multiplyScalar(1.12));
      }
    }
    m.box(0, 276, 0, 11, 9, 11, iron);
    m.dome(0, 285, 0, 5, 6, iron);
    mast(m, 0, 291, 0, 39, 1.5, false);
  },
  arcDeTriomphe(m) {
    const stone = c(0xd6cbb4);
    m.block(-14.9, 0, 15.2, 0.5, 23, stone);
    m.block(14.9, 0, 15.2, 0.5, 23, stone);
    m.portal(0, 0.5, 0, 45, 35, 22, 14.6, 28.7, stone);
    m.box(0, 35.5, 0, 48, 2.2, 25, stone.clone().multiplyScalar(1.05), SMOOTH);
    m.box(0, 37.7, 0, 45, 9.5, 22, stone, SMOOTH);
    m.box(0, 47.2, 0, 46.5, 2.3, 23.5, stone.clone().multiplyScalar(1.05), SMOOTH);
    for (const side of [-1, 1]) {
      m.window(side * 22.5, 0.5, 0, 8.4, 18.7, "x", side, c(0x6f6758), false);
      m.window(-side * 7.25, 0.5, 0, 8.4, 18.7, "x", side, c(0x6f6758), false);
      m.box(0, 29.6, side * 11, 44.6, 1.6, 0.8, stone.clone().multiplyScalar(1.06));
      for (const x of [-14.9, 14.9]) {
        m.box(x, 1, side * 11.4, 9.5, 5, 1.6, stone.clone().multiplyScalar(0.96));
        for (const dx of [-2.8, -0.9, 1.1, 2.9]) m.figure(x + dx, 6, side * 11.9, 7.5 + (dx > 0 ? 1.5 : 0), stone.clone().multiplyScalar(0.9));
        m.box(x, 21, side * 11, 9, 4.6, 0.7, stone.clone().multiplyScalar(0.9));
      }
      for (let i = 0; i < 9; i++) m.round(-20 + i * 5, side * 11.2, [[0.05, 43.6], [1.3, 43.6], [1.3, 43.9], [0, 43.9]], stone.clone().multiplyScalar(0.85), PLAIN, 10);
    }
  },
  sacreCoeur(m) {
    const [stone, shade] = [c(0xeeeade), c(0xd9d4c5)];
    /** A long white dome on a ring of columns. */
    const dome = (x: number, z: number, y: number, radius: number, high: number) => {
      m.round(x, z, [[radius, y], [radius, y + radius * 1.1], [radius * 1.1, y + radius * 1.15]], shade, SMOOTH, 16);
      for (let k = 0; k < 12; k++) m.box(x + radius * Math.sin((k / 12) * 2 * Math.PI), y + radius * 0.15, z + radius * Math.cos((k / 12) * 2 * Math.PI), radius * 0.16, radius * 0.85, radius * 0.16, DARK);
      m.round(x, z, [[radius * 1.08, 0], [radius * 1.1, 0.16], [radius * 1.02, 0.38], [radius * 0.82, 0.62], [radius * 0.5, 0.84], [radius * 0.2, 0.96], [radius * 0.18, 1]].map(([r, h]) => [r!, y + radius * 1.15 + h! * high] as const), stone, TILES, 20);
      m.round(x, z, [[radius * 0.18, y + radius * 1.15 + high], [radius * 0.18, y + radius * 1.5 + high], [0, y + radius * 2 + high]], stone, PLAIN, 8);
    };
    m.block(0, -8, 48, 22, 66, stone);
    m.block(0, 2, 28, 31, 50, stone);
    m.gable(31, 2, 28, 7, 50, shade, stone);
    m.block(0, 27, 34, 15, 12, stone);
    for (const x of [-10, 0, 10]) m.window(x, 0.3, 33, 6.4, 12, "z", 1, DARK, false);
    for (const x of [-7.5, 7.5]) { m.box(x, 15, 30, 2.4, 2, 5, shade); m.round(x, 30, [[1.1, 17], [0.9, 20], [0, 22]], COPPER, PLAIN, 8); }
    m.window(0, 17, 27.1, 7, 12, "z", 1, GLASS, false);
    m.box(0, 31, -6, 26, 7, 26, stone, SMOOTH);
    dome(0, -6, 38, 9, 24);
    for (const a of [-1, 1]) for (const b of [-1, 1]) dome(a * 16, -6 + b * 17, 24, 4.4, 11);
    m.block(0, -40, 13, 62, 13, stone);
    for (const [dx, dz, along, s] of [[0, 6.5, "z", 1], [0, -6.5, "z", -1], [6.5, 0, "x", 1], [-6.5, 0, "x", -1]] as const) m.window(dx, 44, -40 + dz, 7, 15, along, s, DARK, false);
    m.round(0, -40, [[6, 62], [6, 70], [5, 76], [0, 84]], stone, TILES, 12);
    m.stairs(0, 33, 36, 5, 14, shade);
  },
  obelisk(m) {
    const stone = c(0xc49a76);
    m.block(0, 0, 8, 1.5, 8, c(0xa9a296), STONES);
    m.box(0, 1.5, 0, 4.2, 7, 4.2, c(0xb39a86), SMOOTH);
    const [low, high] = [1.25, 0.8];
    for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const on = (side: number, half: number, y: number) => at((a + side * b) * half, y, (b - side * a) * half);
      m.face([on(-1, low, 8.5), on(1, low, 8.5), on(1, high, 29.5), on(-1, high, 29.5)], stone, SMOOTH);
    }
    m.point(0, 29.5, 0, 1.6, 2.6, 1.6, GOLD, PLAIN);
  },
  moulinRouge(m) {
    const red = c(0xb01722);
    m.hall(0, 0, -2, 26, 9, 14, c(0x8f2024));
    m.block(0, -2, 26, 0.3, 14, red);
    m.box(0, 3.2, 5.3, 25, 1, 1.2, red.clone().multiplyScalar(1.5));
    m.round(0, 1, [[4.4, 9], [3.6, 13], [3.1, 17.5], [3.4, 17.7]], red, PLANKS, 10);
    m.round(0, 1, [[3.6, 17.7], [2.6, 20], [0, 21.6]], red.clone().multiplyScalar(0.75), TILES, 10);
    for (const y of [11, 14.5]) m.window(0, y, 4.3, 1.1, 1.8, "z", 1, c(0xffdf8a), false);
    m.beam(at(0, 18, 0), at(0, 18, 5.4), 0.5, DARK);
    sails(m, 18, 5.4, 8.4, c(0xd8403c), c(0xf3d9a0));
  },
  cologne(m) {
    const [stone, dark, lead] = [c(0x7f776b), c(0x645e55), c(0x6d757b)];
    m.block(0, -10, 45, 20, 118, stone);
    m.block(0, -10, 17, 43, 120, stone);
    m.gable(43, -10, 17, 18, 120, lead, stone);
    m.block(0, -22, 82, 20, 28, stone);
    m.block(0, -22, 80, 43, 16, stone);
    m.ridge(0, 43, -22, 80, 18, 16, lead, stone);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const z = 40 - i * 8;
        m.block(side * 23.5, z, 3, 30, 1.8, dark, ROUGH);
        m.point(side * 23.5, 30, z, 2.6, 9, 2.6, dark, PLAIN);
        m.beam(at(side * 22.5, 28, z), at(side * 8.5, 38, z), 1.1, dark);
        m.window(side * 22.5, 4, z - 4, 5, 14, "x", side);
        m.window(side * 8.5, 22, z - 4, 5, 19, "x", side);
      }
      m.window(side * 40, 6, -22, 10, 32, "x", side);
      // A tower: each part is a little narrower, with small points at its corners, and then the long open spire.
      const [x, z] = [side * 16, 58];
      [[28, 0, 48], [24, 48, 38], [18, 86, 20]].forEach(([wide, y, high]) => {
        m.box(x, y === 0 ? -FOOT_M : y!, z, wide!, high! + (y === 0 ? FOOT_M : 0), wide!, stone, SMOOTH);
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          m.box(x + (a * wide!) / 2, y!, z + (b * wide!) / 2, 3, high!, 3, dark, ROUGH);
          m.point(x + (a * wide!) / 2, y! + high!, z + (b * wide!) / 2, 3, 13, 3, dark, PLAIN);
        }
        for (const [dx, dz, along, s] of [[0, 1, "z", 1], [0, -1, "z", -1], [1, 0, "x", 1], [-1, 0, "x", -1]] as const) for (const off of [-0.22, 0.22]) {
          m.window(x + (dx * wide!) / 2 + (along === "z" ? off * wide! : 0), y! + high! * 0.12, z + (dz * wide!) / 2 + (along === "x" ? off * wide! : 0), wide! * 0.24, high! * 0.78, along, s);
        }
      });
      m.round(x, z, [[8.6, 104], [7.4, 112], [0.5, 153]], stone, ROUGH, 8);
      for (let k = 0; k < 8; k++) for (let y = 0; y < 5; y++) {
        const [turn, far] = [((k + 0.5) / 8) * 2 * Math.PI, 7 * (1 - y / 5.6) * 0.97];
        m.box(x + far * Math.sin(turn), 113 + y * 7, z + far * Math.cos(turn), 1.7 * (1 - y / 6), 4.5, 1.7 * (1 - y / 6), DARK);
      }
      m.cross(x, 152, z, 6, dark);
      m.window(side * 16, 0, 72, 7, 14, "z", 1, DARK);
    }
    m.block(0, 64, 8, 60, 10, stone);
    m.window(0, 0, 69, 7, 20, "z", 1, DARK);
    m.window(0, 24, 69, 6.5, 24, "z", 1);
    m.round(0, -70, [[13, -FOOT_M], [13, 20], [8, 24], [8, 42], [0, 58]], stone, SMOOTH, 12);
    m.round(0, -22, [[3, 60], [3, 78], [0, 109]], lead, PLAIN, 8);
  },
  greatStMartin(m) {
    const [stone, roof] = [c(0xcbbd9f), c(0x6d757b)];
    m.block(0, 8, 14, 22, 50, stone);
    m.gable(22, 8, 14, 8, 50, roof, stone);
    for (const side of [-1, 1]) m.block(side * 10, 10, 8, 11, 44, stone);
    m.round(0, -27, [[9, -FOOT_M], [9, 20], [9.5, 20.5], [0, 28]], stone, SMOOTH, 14);
    for (const side of [-1, 1]) m.round(side * 14, -14, [[8.5, -FOOT_M], [8.5, 20], [9, 20.5], [0, 28]], stone, SMOOTH, 14);
    m.block(0, -14, 15, 50, 15, stone);
    for (const y of [30, 40]) for (const [dx, dz, along, s] of [[0, 7.5, "z", 1], [0, -7.5, "z", -1], [7.5, 0, "x", 1], [-7.5, 0, "x", -1]] as const) for (const off of [-3.5, 0, 3.5]) m.window(dx + (along === "z" ? off : 0), y, -14 + dz + (along === "x" ? off : 0), 2, 6, along, s, DARK, false);
    m.point(0, 50, -14, 15, 31, 15, roof);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.round(a * 8, -14 + b * 8, [[2.5, -FOOT_M], [2.5, 54], [3, 54.4], [0, 68]], stone, SMOOTH, 8);
  },
  speyer: (m) => imperialChurch(m, 132, c(0xcfa183), c(0x7f9a8b), 71, true),
  worms: (m) => imperialChurch(m, 110, c(0xc08a72), c(0x6b6660), 62, true),
  mainz(m) {
    imperialChurch(m, 116, c(0xb9705c), c(0x5f666d), 56, true);
    m.round(0, -58 + 31, [[7, 50], [7, 66], [7.6, 66.5], [4.5, 74], [4.5, 78], [0, 84]], c(0xb9705c), SMOOTH, 8);
  },
  baselMinster(m) {
    const stone = c(0xa8584a);
    m.block(0, -4, 32, 12, 60, stone);
    m.block(0, -4, 13, 22, 62, stone);
    m.gable(22, -4, 15, 12, 62, c(0xb9793f), stone);
    m.ridge(0, 22, -12, 34, 11, 13, c(0x5d7a4c), stone);
    m.block(0, -12, 34, 22, 13, stone);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) m.window(side * 16, 2, 20 - i * 8, 3, 8, "x", side);
      const high = side > 0 ? 42 : 40;
      m.block(side * 10.5, 30, 9, high, 9, stone);
      for (const y of [14, 28]) m.window(side * 10.5, y, 34.5, 3.4, 10, "z", 1, DARK);
      m.round(side * 10.5, 30, [[4.2, high], [3.6, high + 8], [0.2, high + 24]], stone, ROUGH, 8);
      for (const a of [-1, 1]) for (const b of [-1, 1]) m.point(side * 10.5 + a * 4, high, 30 + b * 4, 1.6, 7, 1.6, stone, PLAIN);
    }
    m.window(0, 0, 27.1, 5, 9, "z", 1, DARK);
    m.window(0, 11, 27.1, 7, 12, "z", 1);
  },
  rheinturm(m) {
    const concrete = c(0xb9b9b5);
    m.round(0, 0, [[18, -FOOT_M], [16, 3], [8, 8], [5.5, 40], [4.2, 110], [3.9, 160]], concrete, PLAIN, 20);
    m.round(0, 0, [[4, 160], [9, 164], [16, 168], [18, 172]], c(0x9da3a6), PLAIN, 28);
    m.round(0, 0, [[18, 172], [18.4, 177]], GLASS, PLAIN, 28);
    m.round(0, 0, [[18.4, 177], [16, 179], [15, 182], [8, 184], [5, 192], [4, 194]], concrete, PLAIN, 28);
    mast(m, 0, 194, 0, 46, 1.9);
  },
  euromast(m) {
    const concrete = c(0xc4c2ba);
    m.round(0, 0, [[4.6, -FOOT_M], [4.6, 96]], concrete, PLAIN, 20);
    m.round(0, 0, [[9, -FOOT_M], [9, 5], [0, 5.5]], GLASS, PLAIN, 20);
    m.round(0, 0, [[4.6, 31], [8, 32.5], [8, 35.5], [4.6, 36]], c(0x3a6ea5), PLAIN, 20);
    m.round(0, 0, [[4.6, 91], [13, 94], [13, 96]], concrete, PLAIN, 24);
    m.round(0, 0, [[12.6, 96], [12.6, 99.5]], GLASS, PLAIN, 24);
    m.round(0, 0, [[13.4, 99.5], [13.4, 101], [9, 101], [9, 105], [0, 105.4]], WHITE, PLAIN, 24);
    m.round(0, 0, [[1.9, 104], [1.9, 178]], WHITE, PLAIN, 12);
    m.round(0, 0, [[3.2, 168], [3.2, 172], [1.9, 173]], GLASS, PLAIN, 12);
    mast(m, 0, 178, 0, 7, 0.8);
  },
  erasmusBridge(m) {
    const [blue, steel] = [c(0xbcd0da), c(0x8fa3ae)];
    const deckM = 13;
    m.box(0, deckM, 0, 560, 2.2, 33, steel);
    m.box(0, deckM + 2.2, 0, 560, 0.1, 30, c(0x5b5c5f));
    // One pylon with a bend in it, like the neck of a swan.
    const [foot, bend, top] = [60, 88, 118];
    for (const side of [-1, 1]) {
      m.beam(at(foot, -FOOT_M, side * 17), at(bend, 84, side * 3), 5, blue);
      for (let i = 0; i < 16; i++) m.beam(at(foot - 24 - i * 15, deckM + 2, side * 14), at(top - 6 - (i < 8 ? (8 - i) * 2 : 0), 133 - Math.max(0, 8 - i) * 4, side * 1), 0.45, blue);
      for (const k of [0, 1, 2, 3]) m.beam(at(205 + k * 4, deckM + 2, side * 13), at(top - 2, 132 - k * 3, side * 1.5), 0.9, blue);
    }
    m.beam(at(bend - 1, 82, 0), at(top, 139, 0), 7, blue);
    for (const x of [-250, -195, foot, 205, 262]) m.block(x, 0, 7, deckM, 26, c(0xa9a9a2));
  },
  hohenzollernBridge(m) {
    const [green, stone] = [c(0x5f7f74), c(0xa89c88)];
    const deckM = 14;
    m.box(0, deckM - 2, 0, 410, 2.6, 30, green);
    const spans = [[-205, -84], [-84, 84], [84, 205]] as const;
    for (const z of [-14, -5, 5, 14]) for (const [from, to] of spans) {
      const long = to - from;
      const arch = (part: number) => at(from + long * part, deckM + long * 0.17 * 4 * part * (1 - part), z);
      const parts = Math.round(long / 12);
      for (let i = 0; i < parts; i++) {
        const [a, b] = [arch(i / parts), arch((i + 1) / parts)];
        m.beam(a, b, 1.7, green);
        m.beam(at(a.x, a.y + 4, z), at(b.x, b.y + 4, z), 1.2, green);
        m.beam(a, at(b.x, b.y + 4, z), 0.5, green);
        m.beam(at(b.x, deckM, z), at(b.x, b.y + 4, z), 0.7, green);
      }
    }
    for (const x of [-84, 84]) m.block(x, 0, 10, deckM - 2, 36, stone, STONES);
    for (const x of [-206, 206]) for (const z of [-19, 19]) { m.block(x, z, 8, deckM + 8, 8, stone, STONES); m.figure(x, deckM + 8, z, 6, c(0x5f6f68)); }
  },
  kinderdijkMill(m) {
    const [brick, thatch] = [c(0x8b5343), c(0x6a5d4f)];
    m.round(0, 0, [[5.4, -FOOT_M], [5.2, 3]], brick, BRICK, 8);
    m.round(0, 0, [[5.3, 3], [3.4, 13.5], [2.9, 15.5]], thatch, PLANKS, 8);
    m.round(0, 0, [[3.1, 15.5], [3, 17.4], [1.7, 19.2], [0, 19.8]], thatch.clone().multiplyScalar(0.8), PLANKS, 8);
    for (const x of [-2.6, 0, 2.6]) m.box(x, 0.6, 4.95, 0.9, 1.5, 0.25, WHITE);
    m.beam(at(0, 17, -2), at(0, 17, 4.4), 0.7, DARK);
    for (const side of [-1, 1]) m.beam(at(side * 0.8, 17, -2), at(side * 2.4, 0, -9), 0.35, WHITE);
    sails(m, 17, 4.4, 14, c(0xd9cdb4), c(0x6b4a30));
  },
  rheinstein: (m) => castle(m, { wall: c(0xb29a7c), sizeM: 42, keep: { highM: 27, wideM: 9 }, houseM: 15 }),
  reichenstein: (m) => castle(m, { wall: c(0xa08d78), roof: SLATE, sizeM: 48, keep: { highM: 30, wideM: 10 }, houseM: 16 }),
  sooneck: (m) => castle(m, { wall: c(0xa3937c), sizeM: 38, keep: { highM: 24, wideM: 10 }, houseM: 12 }),
  stahleck: (m) => castle(m, { wall: c(0xc9bfae), made: SMOOTH, roof: SLATE, sizeM: 44, keep: { highM: 24, wideM: 9, isRound: true, roof: SLATE }, houseM: 12 }),
  schonburg: (m) => castle(m, { wall: c(0xb48a6c), roof: SLATE, sizeM: 54, keep: { highM: 31, wideM: 11, isRound: true }, houseM: 15 }),
  gutenfels: (m) => castle(m, { wall: c(0xa89a82), sizeM: 38, keep: { highM: 35, wideM: 9 }, houseM: 15 }),
  rheinfels: (m) => castle(m, { wall: c(0x94897a), sizeM: 74, isRuin: true, keep: { highM: 24, wideM: 9 } }),
  katz: (m) => castle(m, { wall: c(0xa79a86), roof: SLATE, sizeM: 40, keep: { highM: 28, wideM: 11, isRound: true }, houseM: 16 }),
  maus: (m) => castle(m, { wall: c(0xa59a88), roof: SLATE, sizeM: 32, keep: { highM: 33, wideM: 8, isRound: true }, houseM: 14 }),
  marksburg(m) {
    castle(m, { wall: c(0xd8cfbd), made: SMOOTH, roof: SLATE, sizeM: 52, keep: { highM: 32, wideM: 8 }, houseM: 15 });
    m.round(-52 * 0.24, 52 * 0.05, [[2.3, 32], [2.3, 40], [0, 41]], c(0xe6dfd0), SMOOTH, 14); // a thinner tower on top
  },
  stolzenfels: (m) => castle(m, { wall: c(0xd9b36c), made: SMOOTH, sizeM: 58, keep: { highM: 34, wideM: 8 }, houseM: 17 }),
  ehrenfels: (m) => castle(m, { wall: c(0xb5925f), sizeM: 30, isRuin: true, keep: { highM: 20, wideM: 7, isRound: true } }),
  laufen: (m) => castle(m, { wall: c(0xe2dac8), made: SMOOTH, roof: RED_TILE, sizeM: 42, keep: { highM: 20, wideM: 8, roof: RED_TILE }, houseM: 10 }),
  foix(m) {
    const stone = c(0xb3a084);
    m.block(0, 0, 62, 7, 20, stone, ROUGH);
    m.teeth(0, 7, 0, 62, 20, stone, 1.2);
    for (const [x, high] of [[-22, 24], [0, 27]] as const) {
      m.block(x, 0, 9, high, 9, stone, ROUGH);
      m.teeth(x, high, 0, 9, 9, stone);
      m.window(x, high * 0.6, 4.5, 1, 3, "z", 1, DARK);
    }
    m.point(-22, 24, 0, 8, 7, 8, SLATE);
    m.round(25, 0, [[6, -FOOT_M], [6, 31], [6.5, 31.5], [6.5, 33], [0, 33]], stone, ROUGH, 18);
    m.teeth(25, 33, 0, 9, 9, stone);
  },
  pfalz(m) {
    const [white, red] = [c(0xefece2), c(0xa8503a)];
    // Like a ship of stone, with its bow to the stream.
    const hull = [[0, 25], [10, 12], [10, -20], [-10, -20], [-10, 12]] as const;
    hull.forEach(([x, z], i) => {
      const [a, b] = hull[(i + 1) % hull.length]!;
      m.face([at(x, -FOOT_M, z), at(a, -FOOT_M, b), at(a, 2.5, b), at(x, 2.5, z)], c(0x8f8677), ROUGH);
      const wide = Math.hypot(a - x, b - z);
      m.face([at(x, 2.5, z), at(a, 2.5, b), at(a, 11.5, b), at(x, 11.5, z)], white, WALLS.plaster, { count: Math.max(1, Math.round(wide / 4)), first: 20 * (NO_SHUTTERS + 9) });
      const [inX, inZ] = [(v: number) => v * 0.68, (v: number) => v * 0.78];
      m.face([at(x * 1.06, 11.3, z * 1.04), at(a * 1.06, 11.3, b * 1.04), at(inX(a), 15, inZ(b)), at(inX(x), 15, inZ(z))], SLATE, TILES);
      m.round(x, z, [[1.5, 7], [1.7, 9], [1.7, 14]], white, SMOOTH, 8);
      m.round(x, z, [[2, 14], [0, 19]], SLATE, TILES, 8);
      for (const k of [0.33, 0.67]) { m.box(x + (a - x) * k, 10.5, z + (b - z) * k, 2.2, 3.4, 2.2, red, PLANKS); m.point(x + (a - x) * k, 13.9, z + (b - z) * k, 2.7, 2.6, 2.7, SLATE); }
    });
    m.round(0, -1, [[4.6, 0], [4.6, 27], [5, 27.3]], white, SMOOTH, 5);
    m.round(0, -1, [[5.2, 27.3], [4, 31], [1.6, 33], [1.6, 35.5], [0, 39]], SLATE, TILES, 5);
  },
  mouseTower(m) {
    const yellow = c(0xd6a24f);
    m.block(0, 0, 8, 18, 8, yellow);
    m.teeth(0, 18, 0, 8.4, 8.4, yellow, 0.9, SMOOTH);
    m.block(5, -2.5, 3.4, 24.5, 3.4, yellow);
    m.teeth(5, 24.5, -2.5, 3.8, 3.8, yellow, 0.7, SMOOTH);
    for (const a of [-1, 1]) m.round(a * 4, 4, [[0.9, 14], [1.1, 16], [1.1, 20.5], [0, 21]], yellow, SMOOTH, 8);
    for (const y of [5, 11]) for (const x of [-1.8, 1.8]) m.window(x, y, 4, 1, 2.6, "z", 1, DARK);
    m.box(5, 25, -2.5, 0.15, 7, 0.15, DARK);
  },
  deutschesEck(m) {
    const [stone, bronze] = [c(0x857d70), c(0x5a7d6d)];
    m.stairs(0, 11, 34, 5, 14, stone);
    m.block(0, 0, 36, 5, 24, stone, STONES);
    m.box(0, 5, 0, 15, 15, 12, stone, STONES);
    m.box(0, 20, 0, 17, 2, 14, stone, STONES);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) m.round(side * (11 + i * 2), -5 + i * 2.6, [[0.9, 5], [0.9, 13], [1.2, 13.6]], stone, STONES, 10);
    // A horse with its rider.
    for (const x of [-1.3, 1.3]) for (const z of [-3, 3]) m.beam(at(x, 22, z), at(x, 27, z * 0.8), 0.8, bronze);
    m.beam(at(0, 28, -4), at(0, 28.6, 3.6), 3.2, bronze);
    m.beam(at(0, 29, 3), at(0, 33.4, 5.6), 1.7, bronze);
    m.beam(at(0, 33.6, 5), at(0, 32.2, 7.8), 1.3, bronze);
    m.beam(at(0, 28.6, -4), at(0, 24, -5.6), 0.8, bronze);
    m.figure(0, 27.5, 0, 9.4, bronze);
    for (const x of [-1.8, 1.8]) m.beam(at(x * 0.5, 29.5, 0.4), at(x, 26, 1.4), 0.9, bronze);
    m.figure(-3.4, 22, 1, 8.6, bronze);
  },
  munot(m) {
    const stone = c(0xbfb29a);
    m.round(0, 0, [[25, -FOOT_M], [24, 17], [24.6, 17.4], [24.6, 19], [23.6, 19], [23.6, 17.5], [0, 17.5]], stone, ROUGH, 32);
    for (let k = 0; k < 28; k++) m.box(24.1 * Math.sin((k / 28) * 2 * Math.PI), 19, 24.1 * Math.cos((k / 28) * 2 * Math.PI), 2, 1.5, 2, stone, ROUGH);
    m.round(-19, -9, [[5, -FOOT_M], [5, 31], [5.5, 31.4], [5.5, 34]], stone, ROUGH, 16);
    m.round(-19, -9, [[6.2, 34], [3, 39], [0, 45]], RED_TILE, TILES, 16);
  },
  belem(m) {
    const stone = c(0xe9dfc9);
    /** A little round tower on a corner, with a ribbed dome. */
    const lookout = (x: number, y: number, z: number, size = 1) => {
      m.round(x, z, [[0.2, y - 2.4 * size], [1.5 * size, y - 0.6 * size], [1.5 * size, y + 2.6 * size], [1.8 * size, y + 2.8 * size]], stone, SMOOTH, 10);
      m.dome(x, y + 2.8 * size, z, 1.5 * size, 1.9 * size, stone.clone().multiplyScalar(0.94), TILES, 10);
      m.round(x, z, [[0.3, y + 4.5 * size], [0, y + 5.6 * size]], stone, PLAIN, 6);
    };
    const bastion = [[-13, -4], [-9, 20], [0, 26], [9, 20], [13, -4]] as const;
    bastion.forEach(([x, z], i) => {
      const [a, b] = bastion[(i + 1) % bastion.length]!;
      m.face([at(x, -FOOT_M, z), at(a, -FOOT_M, b), at(a, 8.5, b), at(x, 8.5, z)], stone, SMOOTH);
      const parts = Math.round(Math.hypot(a - x, b - z) / 2.4);
      for (let k = 0; k < parts; k++) m.box(x + ((a - x) * (k + 0.5)) / parts, 8.5, z + ((b - z) * (k + 0.5)) / parts, 1.4, 1.7, 1.4, stone);
      lookout(x, 8.5, z);
    });
    m.face(bastion.map(([x, z]) => at(x, 8.4, z)), stone, STONES);
    m.block(0, -9, 15, 27, 13, stone);
    m.box(0, 26.6, -9, 16.4, 1, 14.4, stone);
    m.teeth(0, 27.6, -9, 16.2, 14.2, stone, 1.2, SMOOTH);
    m.box(0, 27, -9, 11, 8, 9, stone, SMOOTH);
    m.teeth(0, 35, -9, 11.2, 9.2, stone, 1, SMOOTH);
    for (const a of [-1, 1]) { for (const b of [-1, 1]) lookout(a * 8, 27.5, -9 + b * 7); m.window(a * 4.5, 20, -2.5, 1.5, 3.4, "z", 1, DARK, false); m.window(a * 7.5, 15, -9, 1.6, 4, "x", a, DARK, false); }
    m.box(0, 13, -1.6, 11, 1, 2, stone);
    for (const x of [-3.5, 3.5]) for (const y of [6, 14, 21]) m.window(x, y, -15.5, 1.5, 3.4, "z", -1, DARK, false);
    for (let i = 0; i < 7; i++) m.window(-4.5 + i * 1.5, 14, -2.5, 1.1, 4, "z", 1, DARK, false);
    m.box(0, 18.6, -1.7, 11.4, 0.7, 2.2, stone);
  },
  discoveries(m) {
    const stone = c(0xe4dccb);
    m.block(0, -4, 20, 1.5, 44, stone, STONES);
    m.block(0, -10, 9, 46, 22, stone);
    // Sails that swell to the river, over the bow of a ship.
    for (const side of [-1, 1]) for (const [y, out] of [[16, 8], [27, 6.5], [37, 5]] as const) {
      const curve = [0, 0.3, 0.65, 1].map((k) => at(side * 4.6, y + k * 9.5, 1 + out * Math.sin(k * 2.4)));
      for (let i = 1; i < curve.length; i++) {
        const [a, b] = [curve[i - 1]!, curve[i]!];
        const back = (p: Vector3) => p.clone().setZ(1).setX(side * 4.4);
        m.face(side > 0 ? [a, back(a), back(b), b] : [back(a), a, b, back(b)], stone);
        m.face([at(-4.6, a.y, a.z), at(4.6, a.y, a.z), at(4.6, b.y, b.z), at(-4.6, b.y, b.z)], stone);
      }
    }
    for (const side of [-1, 1]) {
      m.face(side > 0 ? [at(4, 1, 20), at(4.5, 1, -20), at(4.5, 7, -20), at(1, 15, 20)] : [at(-4.5, 1, -20), at(-4, 1, 20), at(-1, 15, 20), at(-4.5, 7, -20)], stone, SMOOTH);
      for (let i = 0; i < 12; i++) m.figure(side * (4.6 - i * 0.2), 4 + i * 0.75, -16 + i * 3, 7, stone.clone().multiplyScalar(0.9));
      m.window(0, 1.5, -21, 4, 9, "z", -1, DARK);
    }
    m.figure(0, 14, 19, 9, stone);
  },
  jeronimos(m) {
    const [stone, roof] = [c(0xe8dfca), c(0xb9704d)];
    m.block(-28, 0, 120, 12, 22, stone);
    m.ridge(-28, 12, 0, 120, 4, 22, roof, stone);
    for (let i = 0; i < 28; i++) { const x = -86 + i * 4.3; m.window(x, 1, 11, 2.6, 7, "z", 1, DARK); m.point(x + 2.1, 12, 11, 1, 4, 1, stone, PLAIN); }
    m.block(58, 0, 52, 24, 24, stone);
    m.ridge(58, 24, 0, 52, 4, 24, roof, stone);
    for (let i = 0; i < 6; i++) { m.window(38 + i * 8.5, 7, 12, 3, 12, "z", 1, GLASS, false); m.point(34 + i * 9.6, 24, 12, 1.6, 7, 1.6, stone, PLAIN); }
    m.box(58, 0, 13, 11, 26, 3, stone.clone().multiplyScalar(0.95), ROUGH);
    m.window(58, 0, 14.6, 6, 12, "z", 1, DARK, false);
    for (const a of [-5, 0, 5]) m.point(58 + a, 26, 13.5, 2, a === 0 ? 9 : 6, 2, stone, PLAIN);
    m.block(36, 4, 11, 32, 11, stone);
    m.round(36, 4, [[5, 32], [5, 40], [5.6, 40.4]], stone, SMOOTH, 12);
    m.dome(36, 40.4, 4, 5.2, 6, stone, TILES, 12);
    m.cross(36, 46, 4, 4, stone);
  },
  bridge25April: (m) => hangingBridge(m, { towersM: 506, highM: 190, deckM: 72, endM: 1290, color: c(0xb0402c) }),
  cristoRei(m) {
    const stone = c(0xd9d3c4);
    m.block(0, 0, 30, 4, 30, stone, STONES);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(at(a * 9.5, 0, b * 9.5), at(a * 6.5, 72, b * 6.5), 6, stone);
    for (const turned of [false, true]) for (const side of [-1, 1]) m.box(turned ? side * 7 : 0, 64, turned ? 0 : side * 7, turned ? 4 : 14, 11, turned ? 14 : 4, stone);
    m.box(0, 75, 0, 21, 6, 21, stone);
    m.figure(0, 81, 0, 28, c(0xe6e1d5));
    for (const side of [-1, 1]) m.beam(at(side * 2, 103, 0), at(side * 14, 103, 0), 2.6, c(0xe6e1d5));
  },
  clerigos(m) {
    const stone = c(0xb0a48f);
    m.block(0, 20, 20, 16, 40, stone);
    m.gable(16, 20, 20, 6, 40, RED_TILE, stone);
    m.box(0, -FOOT_M, 40, 21, 31, 2, WHITE, SMOOTH);
    const z = -26;
    [[9, -FOOT_M, 20], [8.4, 20, 16], [7.8, 36, 15], [5.6, 51, 11]].forEach(([wide, y, high]) => {
      m.box(0, y!, z, wide!, high! - Math.min(0, y!), wide!, stone, SMOOTH);
      m.box(0, y! + high! - Math.min(0, y!) - 1, z, wide! + 1.6, 1.2, wide! + 1.6, stone.clone().multiplyScalar(1.1));
      if (y! > 0) for (const [dx, dz, along, s] of [[0, 1, "z", 1], [0, -1, "z", -1], [1, 0, "x", 1], [-1, 0, "x", -1]] as const) m.window((dx * wide!) / 2, y! + 3, z + (dz * wide!) / 2, wide! * 0.36, high! * 0.6, along, s, DARK, false);
    });
    m.dome(0, 62, z, 2.8, 5.5, stone);
    m.round(0, z, [[1.1, 67], [1, 70], [0, 72]], stone, PLAIN, 8);
    m.cross(0, 71.5, z, 4, DARK);
  },
  laRochelle(m) {
    const stone = c(0xd8cfba);
    m.block(32, 0, 15, 37, 15, stone, ROUGH);
    m.round(25, 5, [[5, -FOOT_M], [5, 37], [5.6, 37.5], [5.6, 39.5], [0, 39.5]], stone, ROUGH, 14);
    m.round(39, -5, [[4.4, -FOOT_M], [4.4, 42], [5, 42.5], [5, 44], [0, 44]], stone, ROUGH, 14);
    m.teeth(32, 37, 0, 16, 16, stone, 1.3);
    m.round(-32, 0, [[8, -FOOT_M], [8, 19], [8.7, 19.5], [8.7, 22], [0, 22]], stone, ROUGH, 18);
    m.teeth(-32, 22, 0, 12, 12, stone, 1.3);
    m.round(-37, -6, [[3, -FOOT_M], [3, 27], [0, 31]], stone, ROUGH, 12);
    m.block(-58, -4, 40, 9, 2, stone, ROUGH);
    for (const [x, z] of [[32, 7.5], [-32, 8]] as const) for (const y of [9, 20]) if (x > 0 || y < 12) m.window(x, y, z, 1.4, 3.4, "z", 1, DARK);
  },
  northCapeGlobe(m) {
    const steel = c(0x3c4043);
    for (let i = 0; i < 3; i++) m.block(0, 0, 10 - i * 2.4, 0.6 + i * 0.6, 10 - i * 2.4, c(0x9a9890), STONES);
    m.round(0, 0, [[0.5, 1.8], [0.4, 4]], steel, PLAIN, 10);
    const [middle, radius] = [7, 3.1];
    const on = (up: number, around: number) => at(radius * Math.cos(up) * Math.sin(around), middle + radius * Math.sin(up), radius * Math.cos(up) * Math.cos(around));
    for (let k = 0; k < 12; k++) m.wire(Array.from({ length: 13 }, (_, i) => on((i / 12 - 0.5) * Math.PI, (k / 12) * 2 * Math.PI)), 0.13, steel);
    for (const up of [-1, -0.5, 0, 0.5, 1]) m.wire(Array.from({ length: 25 }, (_, i) => on(up, (i / 24) * 2 * Math.PI)), 0.13, steel);
  },
  bryggen(m) {
    const colors = [0x9a3a2c, 0xd9a441, 0xf0e9d8, 0x9a3a2c, 0xb8652f, 0xf0e9d8, 0x8e2f25, 0xd9a441, 0xa84632, 0xefe3c4, 0x8e2f25].map(c);
    colors.forEach((color, i) => {
      const x = (i - 5) * 8.3;
      const [wide, high] = [7.9, 8.4 + (i % 3) * 0.5];
      m.block(x, -12, wide, 0.4, 32, c(0x8b8a84), STONES);
      m.hall(x, 0.4, -12, wide, high, 32, color, WALLS.wood);
      m.gable(high + 0.4, -12, wide, 5.4, 32, c(0x7d4a38), color);
      m.box(x, high + 1.4, 4.1, 1.5, 1.9, 0.2, WHITE);
      m.box(x, high + 1.5, 4.2, 1.1, 1.6, 0.2, GLASS);
      m.beam(at(x, high + 4.6, 3.8), at(x, high + 4.6, 5.6), 0.25, DARK);
    });
  },
  ventoux(m) {
    m.hall(6, 0, -2, 20, 9, 12, WHITE);
    m.block(6, -2, 20, 0.4, 12, WHITE);
    m.block(-4, 0, 11, 14, 11, WHITE);
    m.round(-4, 0, [[4.3, 14], [3.6, 30], [4.4, 30.5], [4.4, 32], [2.6, 32.5]], WHITE, SMOOTH, 12);
    for (const y of [17, 21, 25]) m.round(-4, 0, [[4.5, y], [4.5, y + 0.8]], c(0xb9bcbc), PLAIN, 12);
    mast(m, -4, 32, 0, 20, 1.5);
  },
  picDuMidi(m) {
    const wall = c(0xcfc8ba);
    m.block(0, 0, 116, 12, 17, wall, ROUGH);
    m.hall(0, 12, 0, 104, 8, 14, wall);
    for (const [x, radius, y] of [[-48, 6, 18], [-32, 4, 20], [-12, 4.6, 20], [14, 4, 20], [44, 8, 16]] as const) {
      m.round(x, 0, [[radius, 0], [radius, y + 3]], WHITE, SMOOTH, 18);
      m.dome(x, y + 3, 0, radius, radius, c(0xe8ecee), METAL, 18);
    }
    m.block(28, -2, 11, 30, 11, wall);
    mast(m, 28, 30, -2, 72, 2.6);
  },
  lourdes(m) {
    const [stone, blue] = [c(0xd9d2c2), c(0x5f6b78)];
    m.block(0, -6, 20, 26, 46, stone);
    m.gable(26, -6, 20, 10, 46, blue, stone);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) { m.window(side * 10, 9, 12 - i * 7, 2.6, 13, "x", side); m.block(side * 10.6, 15.5 - i * 7, 2, 22, 1.4, stone); }
      m.block(side * 9.5, 18, 5.5, 34, 5.5, stone);
      m.round(side * 9.5, 18, [[3.1, 34], [0, 54]], blue, TILES, 8);
      // The ramps that go round the square.
      m.wire(Array.from({ length: 9 }, (_, i) => at(side * (13 + 22 * Math.sin((i / 8) * 2.1)), 9 - i * 1.1, 20 + i * 5)), 4, stone);
    }
    m.block(0, 19, 8.5, 46, 8.5, stone);
    m.round(0, 19, [[4.8, 46], [0, 71]], blue, TILES, 8);
    m.window(0, 30, 23.3, 3.4, 10, "z", 1, DARK);
    m.window(0, 11, 23.3, 4.4, 9, "z", 1, DARK);
    m.block(0, 28, 32, 9, 20, stone);
    for (const x of [-10, 0, 10]) m.window(x, 0, 38, 6, 8, "z", 1, c(0x8c7a4a), false);
    m.round(0, 28, [[8, 9], [8, 11]], stone, SMOOTH, 18);
    m.dome(0, 11, 28, 8, 5, c(0x9aa2a6), METAL, 18);
    m.round(0, 28, [[0.9, 15.6], [1.1, 17], [0, 18.5]], GOLD, PLAIN, 8);
  },
  muurChapel(m) {
    const [brick, stone] = [c(0xb98d67), c(0xe0d6c0)];
    m.round(0, 0, [[7.6, -FOOT_M], [7.6, 0.8], [6.6, 0.8], [6.6, 7.6], [7.2, 8], [7.2, 8.7]], brick, BRICK, 8);
    for (let k = 0; k < 8; k++) { const turn = (k / 8) * 2 * Math.PI; m.box(6.6 * Math.sin(turn), 0.8, 6.6 * Math.cos(turn), 1, 7.2, 1, stone); }
    m.round(0, 0, [[7.3, 8.7], [6.6, 10.5], [5, 12.6], [3.4, 13.8]], SLATE, TILES, 16);
    m.round(0, 0, [[2.4, 13.6], [2.4, 16.6], [2.8, 16.9]], stone, SMOOTH, 8);
    m.round(0, 0, [[2.7, 16.9], [1.8, 18.6], [0.4, 19.6], [0.5, 20], [0, 21]], SLATE, TILES, 12);
    m.cross(0, 20.6, 0, 2.4, GOLD);
    m.box(0, 0, 7, 4.6, 6.4, 2, stone);
    m.gable(6.4, 7, 4.6, 1.8, 2, SLATE, stone);
    m.window(0, 0.8, 8, 2, 4, "z", 1, c(0x4a3324), false);
  },
  covadonga(m) {
    const [pink, roof] = [c(0xcf9a86), c(0xa9604a)];
    m.block(0, -4, 20, 12, 40, pink);
    m.block(0, -4, 9, 19, 42, pink);
    m.gable(19, -4, 9, 6, 42, roof, pink);
    m.block(0, -14, 28, 19, 9, pink);
    m.ridge(0, 19, -14, 28, 6, 9, roof, pink);
    m.round(0, -25, [[6, -FOOT_M], [6, 14], [0, 20]], pink, SMOOTH, 12);
    for (const side of [-1, 1]) {
      m.block(side * 8, 18, 6.6, 26, 6.6, pink);
      for (const y of [8, 18]) m.window(side * 8, y, 21.3, 2.2, 6, "z", 1, DARK, false);
      m.round(side * 8, 18, [[3.5, 26], [3, 29], [0, 43]], pink, ROUGH, 8);
      for (const a of [-1, 1]) for (const b of [-1, 1]) m.point(side * 8 + a * 3, 26, 18 + b * 3, 1.1, 5, 1.1, pink, PLAIN);
      for (let i = 0; i < 5; i++) m.window(side * 10, 3, 10 - i * 7, 1.6, 6, "x", side, GLASS, false);
    }
    m.portal(0, 0, 20, 9.4, 10, 3, 5, 8, pink);
    m.stairs(0, 22, 18, 2, 5, c(0xb9ad9b));
  },
  amalfiCathedral(m) {
    const [light, dark] = [c(0xeae2cf), c(0x6e5a4c)];
    m.block(0, -12, 24, 15, 40, light);
    m.gable(15, -12, 24, 6, 40, c(0xa9785a), light);
    // Stripes of light and dark stone, with gold at the top.
    for (let i = 0; i < 15; i++) m.box(0, 9 + i * 0.9, 9, 25, 0.9, 2.4, i % 2 ? dark : light);
    m.box(0, 9, 8.6, 25, 13.4, 2.6, light);
    m.gable(22.4, 9, 14, 6, 2.6, c(0xa9785a), GOLD);
    m.box(0, 13.5, 10.3, 12, 7.5, 0.4, c(0xc9a75a));
    m.block(0, 12, 27, 2, 9, light);
    for (let i = 0; i < 5; i++) { m.portal(-10 + i * 5, 2, 15.4, 5, 7.4, 1.2, 3.2, 6, i % 2 ? light : light.clone().multiplyScalar(0.94)); }
    m.box(0, 9.3, 12.6, 26, 0.7, 7, light);
    m.stairs(0, 16.5, 13, 2, 13, c(0xbdb3a2));
    const x = -17;
    m.block(x, 6, 7, 26, 7, c(0xd9c8a6));
    for (const y of [11, 18]) for (const s of [1, -1]) m.window(x, y, 6 + s * 3.5, 2.6, 4.6, "z", s, DARK, false);
    const [green, yellow] = [c(0x3f8a6a), c(0xe0b840)];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { m.round(x + a * 2.7, 6 + b * 2.7, [[1.3, 26], [1.3, 29]], yellow, SMOOTH, 10); m.dome(x + a * 2.7, 29, 6 + b * 2.7, 1.4, 1.7, green, TILES, 10); }
    m.round(x, 6, [[2.6, 26], [2.6, 33]], yellow, SMOOTH, 14);
    m.dome(x, 33, 6, 2.8, 3.6, green, TILES, 14);
  },
  positanoChurch(m) {
    const cream = c(0xefe0b8);
    m.block(0, -4, 22, 12, 36, cream);
    m.box(0, 12, 14, 14, 5, 1.2, WHITE, SMOOTH);
    m.point(0, 17, 14, 13, 2.6, 1.2, WHITE, PLAIN);
    m.round(0, -8, [[7.2, 12], [7.2, 16], [7.8, 16.4]], cream, SMOOTH, 20);
    // A dome with rings of green, yellow and blue tiles.
    const tiles = [0x3f8a6a, 0xe0b840, 0x3f8a6a, 0x3d6f9e, 0xe0b840, 0x3f8a6a, 0xe0b840].map(c);
    tiles.forEach((color, i) => { const on = (k: number) => [7.6 * Math.sqrt(1 - (k / 7) ** 2), 16.4 + (k / 7) * 8.6] as const; m.round(0, -8, [on(i), on(i + 1)], color, TILES, 20); });
    m.round(0, -8, [[1.2, 24.6], [1.2, 27], [0, 29]], cream, PLAIN, 8);
    m.block(15, 10, 5.4, 21, 5.4, cream);
    for (const y of [9, 15]) m.window(15, y, 12.7, 1.7, 3.6, "z", 1, DARK, false);
    m.dome(15, 21, 10, 2.5, 3.2, c(0x3f8a6a), TILES, 10);
    for (const x of [-7, 0, 7]) m.window(x, 0, 14, x === 0 ? 3 : 2, x === 0 ? 6 : 4, "z", 1, DARK, false);
  },
  brocken(m) {
    mast(m, -16, 0, -8, 123, 3.2);
    for (const k of [0, 1, 2]) m.beam(at(-16 + 8 * Math.sin(k * 2.1), -FOOT_M, -8 + 8 * Math.cos(k * 2.1)), at(-16, 34, -8), 1, c(0xc23a2c));
    m.hall(11, 0, 4, 15, 30, 15, c(0xc9c4b8));
    m.block(11, 4, 15, 0.4, 15, c(0x8b8a84));
    m.dome(11, 30, 4, 7, 8, WHITE, PLAIN, 20);
    m.hall(5, 0, 17, 27, 7, 11, c(0xa99c88), WALLS.stone);
  },
  feldberg(m) {
    m.block(0, 0, 14, 5, 14, c(0x8b8a84), STONES);
    m.box(0, 5, 0, 11, 25, 11, c(0x54483d), PLANKS);
    m.box(0, 30, 0, 13, 1, 13, WHITE);
    m.box(0, 31, 0, 11, 3.4, 11, GLASS);
    m.box(0, 34.4, 0, 12, 1.2, 12, c(0x54483d));
    for (const y of [11, 17, 23]) for (const [dx, dz, along, s] of [[0, 5.5, "z", 1], [5.5, 0, "x", 1], [-5.5, 0, "x", -1], [0, -5.5, "z", -1]] as const) m.window(dx, y, dz, 1.4, 2.4, along, s, GLASS, false);
    mast(m, 0, 35.6, 0, 22, 1);
  },
};

export const LANDMARK_KINDS = Object.keys(MODELS) as LandmarkKind[];

/** One group for the landscape around the rider, and one for the land far away, which is drawn on its own behind it. */
export function landmarkModels(landmarks: readonly Landmark[], photos?: HousePhotos): { near: Group; far: Group } {
  const [near, far] = [new Group(), new Group()];
  const material = builtMaterial(FrontSide, photos);
  for (const { kind, east, north, height, turn } of landmarks) {
    const shape = landmarkShape(kind);
    for (const group of [near, far]) {
      const model = new Mesh(shape, material);
      model.position.set(east, height, -north);
      model.rotation.y = turn;
      model.castShadow = model.receiveShadow = group === near;
      group.add(model);
    }
  }
  return { near, far };
}

export function landmarkShape(kind: LandmarkKind): BufferGeometry {
  const model = new Model();
  MODELS[kind](model);
  return model.build();
}
