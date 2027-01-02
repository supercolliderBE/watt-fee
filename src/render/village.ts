// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, ShapeUtils, Vector2, Vector3, type BufferGeometry } from "three";
import { areaOf } from "../core/route/building.ts";
import { type Box, drawnBox, LARGE_M2 } from "../world/house-box.ts";
import type { Roadside } from "../world/roadside.ts";
import type { HouseStyle } from "./house-style.ts";
import { BRIGHT_FRAMES, CITY_FRONTS, COLUMN_M, FLOOR_M, GRAVEL, NO_SHUTTERS, NO_WINDOWS, PLANKS, STONES, TILES, WALLS } from "./made-of.ts";
import { Faces } from "./faces.ts";

type Building = Roadside["buildings"][number];

const LARGEST_WITH_ROOF_M2 = 900;
const HIGHEST_WITH_ROOF_M = 17;
const SHED_M2 = 40;
const [FLAT_FROM_M, TOWER_FROM_M] = [9, 45]; // in a city

const [ZINC, GLASS, TIMBER, POT, COPPER] = [0x6d7478, 0x26333f, 0x7a5233, 0x9a5b44, 0x5c8a78].map((color) => new Color(color)) as [Color, Color, Color, Color, Color];
const FLOWERS = [0xc8283c, 0xe0567f, 0xe8e2ee].map((color) => new Color(color));
const FRAMED_TO_M = 14; // beams of wood do not go higher
const [SHADE_M, SHADE] = [0.8, 0.66]; // below a roof
const [ROW_M, ONE_OF_A_ROW_M] = [26, 13]; // a longer wall looks like more houses in a row
const [STONE, FLAT, WHITE] = [new Color(0xb9b1a2), new Color(0x8b8b88), new Color(0xf0ece2)];
const VERANDA = { deepM: 1.9, fromDeepM: 6.2, postsM: 2.6 };

/** What one building looks like. */
interface Look {
  style: HouseStyle;
  wall: Color;
  /** One of WALLS. */
  made: number;
  roof: Color;
  /** A number that is always the same for the same building. */
  some: number;
  /** In a city: its kind of windows, and whether it has shops. */
  front: keyof typeof CITY_FRONTS | undefined;
}

/** All buildings of one stretch of the road together. */
export function villageShape(buildings: readonly Building[], style: HouseStyle): BufferGeometry {
  const faces = new Faces();
  for (const building of buildings) {
    // The same building always looks the same.
    const some = Math.abs(Math.round(building.east * 7 + building.north * 13));
    const area = areaOf(building.corners);
    const { church, city } = style;
    const isInCity = building.isCity && !building.isChurch;
    const isTower = isInCity && building.heightM > TOWER_FROM_M;
    const walls = (isInCity && city.walls) || style.walls;
    let [kind, colors] = walls[(some >> 2) % walls.length]!;
    if (area > LARGE_M2 && (kind === "stone" || kind === "framed")) kind = "plaster";
    if (kind === "framed" && building.heightM > FRAMED_TO_M) kind = "plaster";
    if (building.isChurch) [kind, colors] = [church.wall[0], [church.wall[1]]];
    const look: Look = { style, wall: colors[some % colors.length]!, made: WALLS[kind], roof: style.roofs[(some >> 3) % style.roofs.length]!, some, front: isTower ? "glass" : isInCity ? city.front : undefined };
    const box = drawnBox(building.corners);
    // Verandas and balconies are on the side of the road.
    if (-box.z * (building.road.east - box.east) - box.x * (building.road.north - box.north) < 0) [box.x, box.z] = [-box.x, -box.z];
    const isHouse = !(isInCity && city.isFlat && building.heightM > FLAT_FROM_M) && area < LARGEST_WITH_ROOF_M2 && building.heightM < HIGHEST_WITH_ROOF_M && box.isWhole;
    const isFlat = !building.isChurch && area > SHED_M2 && ((some >> 4) % 20) / 20 < style.flat;
    const joined = isHouse ? joinedSides(box, building) : [];
    faces.origin.set(box.east, building.height, -box.north);
    const footM = building.height - building.lowestM + 0.5;
    if (isHouse && !isFlat) house(faces, box, building, footM, area, look, joined);
    else block(faces, box, building, footM, look, isHouse);
    if (building.isChurch) tower(faces, box, footM, building.floors * FLOOR_M + 4, look);
  }
  return faces.build();
}

/** Which sides of a house have another house against them: its front, right, back and left. In a row, the roof goes along it, so the box is turned when needed. */
function joinedSides(box: Box, { joins, road }: Building): boolean[] {
  const sides = () => {
    const found = [false, false, false, false];
    for (const { east, north } of joins) {
      const [dx, dz] = [east - box.east, box.north - north];
      const [along, side] = [(dx * box.x + dz * box.z) / box.long, (dz * box.x - dx * box.z) / box.deep];
      found[Math.abs(along) > Math.abs(side) ? (along > 0 ? 1 : 3) : side > 0 ? 0 : 2] = true;
    }
    return found;
  };
  const found = sides();
  if ((!found[0] && !found[2]) || found[1] || found[3]) return found;
  [box.long, box.deep, box.x, box.z] = [box.deep, box.long, -box.z, box.x];
  if (-box.z * (road.east - box.east) - box.x * (road.north - box.north) < 0) [box.x, box.z] = [-box.x, -box.z];
  return sides();
}

/** Places in a building: `along` its long side, up, and to the side. */
const placesIn = ({ x, z }: Box) => (along: number, up: number, side: number) => new Vector3(along * x - side * z, up, along * z + side * x);

type At = ReturnType<typeof placesIn>;

/** A box in a building, given by the middle of its bottom. */
function boxIn(faces: Faces, at: At, [along, up, side]: readonly [number, number, number], long: number, high: number, deep: number, color: Color, made?: number): void {
  const around = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  const corner = ([a, b]: readonly [number, number], y: number) => at(along + (a * long) / 2, up + y, side + (b * deep) / 2);
  around.forEach((a, i) => {
    const b = around[(i + 1) % 4]!;
    faces.face([corner(a, 0), corner(b, 0), corner(b, high), corner(a, high)], color, made);
  });
  faces.face(around.map((a) => corner(a, high)), color, made);
  faces.face(around.map((a) => corner(a, 0)).reverse(), color, made);
}

/** Walls from `fromM` up to `topM`, with the shadow of the roof at their top. */
function wallsAround(faces: Faces, corners: Vector3[], fromM: number, topM: number, { style, some, front }: Look, color: Color, made: number, isShaded = true, blind: readonly boolean[] = []): void {
  const row = ((front && style.city.walls) || style.walls).find(([kind]) => kind === "plaster")?.[1] ?? [color];
  const windows = 20 * (front ? CITY_FRONTS[front] : style.isBright ? BRIGHT_FRAMES : style.shutters === "none" ? NO_SHUTTERS : 0);
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length]!;
    const length = from.distanceTo(to);
    if (length < 0.2) return;
    const houses = length > ROW_M && made === WALLS.plaster ? Math.round(length / ONE_OF_A_ROW_M) : 1;
    for (let n = 0; n < houses; n++) {
      const [a, b] = [n, n + 1].map((k) => from.clone().lerp(to, k / houses)) as [Vector3, Vector3];
      const width = length / houses;
      const at = (corner: Vector3, up: number) => corner.clone().setY(up);
      const hasWindows = made < 2 * NO_WINDOWS && width >= 2.2 && !blind[i];
      const count = Math.max(1, Math.round(width / COLUMN_M));
      // Every 20 columns are another house, with shutters of another colour.
      const columns = hasWindows ? { count, first: windows + ((some + n) % 50) * 20 + Math.min((i % 4) * 5, Math.max(0, 20 - count)) } : undefined;
      const kind = hasWindows ? made : NO_WINDOWS + (made % NO_WINDOWS) + 5;
      const own = n === 0 ? color : row[(some + n) % row.length]!;
      const shadeM = isShaded ? Math.max(fromM + 0.5, topM - SHADE_M) : topM;
      faces.face([at(a, fromM), at(b, fromM), at(b, shadeM), at(a, shadeM)], own, kind, columns);
      if (isShaded) faces.face([at(a, shadeM), at(b, shadeM), at(b, topM), at(a, topM)], own, kind, columns, own.clone().multiplyScalar(SHADE));
    }
  });
}

/** Above the windows on each floor, and below those higher up. */
function bands(faces: Faces, corners: Vector3[], floors: number, color: Color, blind: readonly boolean[]): void {
  corners.forEach((from, i) => {
    if (blind[i]) return;
    const to = corners[(i + 1) % corners.length]!;
    const along = to.clone().sub(from).normalize();
    const out = new Vector3(-along.z, 0, along.x).multiplyScalar(0.03);
    for (let floor = 0; floor < floors; floor++) {
      for (const [low, high] of floor === 0 ? [[2.27, 2.43]] as const : [[0.6, 0.73], [2.27, 2.43]] as const) {
        const at = (corner: Vector3, up: number) => corner.clone().add(out).setY(floor * FLOOR_M + up);
        faces.face([at(from, low), at(to, low), at(to, high), at(from, high)], color);
      }
    }
  });
}

function house(faces: Faces, box: Box, { floors: realFloors, isChurch }: Building, footM: number, area: number, look: Look, joined: readonly boolean[]): void {
  const { style, wall, made, some } = look;
  const at = placesIn(box);
  const isShed = area < SHED_M2;
  const isHome = !isShed && !isChurch;
  const roofM = isChurch ? Math.min(8, box.deep * 0.6) : Math.min(style.highestRoofM, box.deep * style.steep);
  const floors = isShed ? 1 : Math.min(isChurch ? 99 : style.mostFloors, realFloors);
  const wallM = isShed ? 2.5 : floors * FLOOR_M + (look.front ? 0 : 0.25);
  const [long, deep] = [box.long / 2, box.deep / 2];
  const isInRow = joined.some(Boolean);
  const hasVeranda = isHome && !isInRow && style.veranda && box.deep > VERANDA.fromDeepM && box.long > VERANDA.fromDeepM;
  const front = hasVeranda ? deep - VERANDA.deepM : deep; // the roof covers the veranda too
  const corners = [at(-long, 0, front), at(long, 0, front), at(long, 0, -deep), at(-long, 0, -deep)];
  // A chalet stands on its own; rows in the towns of the Alps are plastered.
  const isTimber = isHome && !isInRow && style.woodAbove !== undefined && (floors > 1 || some % 2 === 0);
  const wood = isTimber ? style.woodAbove![some % style.woodAbove!.length]! : wall;
  const upper = isTimber ? WALLS.wood : made;
  if (isTimber && floors > 1) {
    wallsAround(faces, corners, -footM, FLOOR_M, look, wall, made, false, joined);
    wallsAround(faces, corners, FLOOR_M, wallM, look, wood, upper, true, joined);
  } else wallsAround(faces, corners, -footM, wallM, look, wood, isHome ? upper : upper + NO_WINDOWS, true, joined);
  if (isHome && style.bands && made === WALLS.brick) bands(faces, corners, floors, style.bands, joined);
  if (hasVeranda) veranda(faces, at, { long, deep, wallM, footM, floors }, made === WALLS.wood ? WHITE : TIMBER);

  const topM = wallM + roofM;
  const over = isShed || isChurch ? 0.45 : style.overM;
  const onRoof = (side: number) => topM + THICK_M - (Math.abs(side) / deep) * roofM;
  const slopes: Slopes = { long, deep, wallM, roofM, over };
  if (isHome && style.shape === "hip" && !isInRow) hipRoof(faces, at, slopes, look);
  else {
    faces.face([at(long, wallM, deep), at(long, wallM, -deep), at(long, topM, 0)], wood, upper + NO_WINDOWS);
    faces.face([at(-long, wallM, -deep), at(-long, wallM, deep), at(-long, topM, 0)], wood, upper + NO_WINDOWS);
    const hasTopWalls = isHome && (style.gable === "curved" || (style.gable === "stepped" && some % 7 === 0));
    const pastM = hasTopWalls ? 0 : isHome && over > 0.7 ? 1 : 0.35;
    gableRoof(faces, at, slopes, look, isShed, [joined[3] ? 0 : pastM, joined[1] ? 0 : pastM]);
    if (hasTopWalls) for (const side of [1, -1]) if (!joined[side > 0 ? 1 : 3]) topWall(faces, at, slopes, side, style.gable === "curved" ? CURVES : STEPS, wall, made);
  }
  if (!isHome) return;

  const chimneys = { none: [], one: [some % 2 ? 0.5 : -0.5], ends: [-1, 1].map((end) => end * (1 - 0.55 / long)), two: long > 8 ? [-0.55, 0.6] : [some % 2 ? 0.5 : -0.5] }[style.chimneys];
  for (const place of chimneys) {
    const side = style.chimneys === "ends" ? 0 : deep * (some % 3 === 0 ? -0.3 : 0.25);
    const high = topM + 0.85 - onRoof(side) + 0.5;
    boxIn(faces, at, [long * place, onRoof(side) - 0.5, side], 0.85, high, 0.6, made === WALLS.brick || made === WALLS.stone ? wall : POT, made === WALLS.stone ? STONES : WALLS.brick + NO_WINDOWS);
    boxIn(faces, at, [long * place, onRoof(side) - 0.5 + high, side], 1, 0.1, 0.75, STONE);
    for (const beside of [-0.2, 0.2]) boxIn(faces, at, [long * place + beside, onRoof(side) - 0.4 + high, side], 0.2, 0.28, 0.2, POT);
  }
  const windows = style.windowsInRoof === "none" ? 0 : Math.min(3, Math.floor(long / 2.6));
  for (let i = 0; i < windows && some % 5 < 4; i++) {
    const along = ((i + 0.5) / windows - 0.5) * 1.5 * long;
    const isDormer = style.windowsInRoof === "dormers" ? some % 5 < 3 : style.windowsInRoof === "both" && some % 5 < 2;
    for (const side of [1, -1]) {
      if (isDormer && 0.6 * roofM > 1.65) dormer(faces, at, along * side, side, { deep, roofM, onRoof }, wall, look);
      else if (style.windowsInRoof !== "dormers") skylight(faces, at, along * side, side * deep * 0.5, side, onRoof);
    }
  }
  if (!style.balcony || floors < 2 || (isInRow && style.woodAbove)) return;
  const { color, hasFlowers } = style.balcony;
  const flowers = hasFlowers ? FLOWERS[some % FLOWERS.length] : undefined;
  if (style.woodAbove) for (let floor = 1; floor < Math.min(floors, 4); floor++) balcony(faces, at, [0, floor * FLOOR_M, deep], 2 * long - 0.6, color, flowers);
  else if (some % 3 > 0) for (let floor = 1; floor < Math.min(floors, 4); floor++) balcony(faces, at, [0, floor * FLOOR_M, deep], Math.min(some % 2 ? 5.5 : 2.6, 2 * long - 1), color, flowers);
}

const THICK_M = 0.18; // of a roof
/** `long` and `deep` are half of the house. */
interface Slopes { long: number; deep: number; wallM: number; roofM: number; over: number }

/** Two slopes, which reach `pastM` further than the walls at the left and the right end. */
function gableRoof(faces: Faces, at: At, { long, deep, wallM, roofM, over }: Slopes, { style, roof }: Look, isShed: boolean, [pastLeft, pastRight]: readonly [number, number]): void {
  const [topM, thick, { board }] = [wallM + roofM, THICK_M, style];
  const [wide, middle] = [2 * long + pastLeft + pastRight, (pastRight - pastLeft) / 2];
  const eaveM = wallM - (over / deep) * roofM;
  for (const side of [1, -1]) {
    // To the right as seen from this side.
    const [start, end] = side > 0 ? [-long - pastLeft, long + pastRight] : [-long - pastRight, long + pastLeft];
    const eave = (x: number, up: number) => at(x * side, eaveM + up, (deep + over) * side);
    const ridge = (x: number, up: number) => at(x * side, topM + up, 0);
    faces.face([eave(start, thick), eave(end, thick), ridge(end, thick), ridge(start, thick)], roof, style.roofMade);
    faces.face([eave(end, 0), eave(start, 0), ridge(start, 0), ridge(end, 0)], board);
    faces.face([eave(start, 0), eave(end, 0), eave(end, thick), eave(start, thick)], board);
    faces.face([eave(end, 0), ridge(end, 0), ridge(end, thick), eave(end, thick)], board);
    faces.face([ridge(start, 0), eave(start, 0), eave(start, thick), ridge(start, thick)], board);
    if (isShed) continue;
    boxIn(faces, at, [middle, eaveM + 0.04, side * (deep + over + 0.06)], wide, 0.12, 0.13, ZINC); // the gutter
    if (over < 0.6) boxIn(faces, at, [side * (long - 0.25), -0.3, side * (deep + 0.06)], 0.09, eaveM + 0.35, 0.09, ZINC);
  }
  // The ridge has tiles of its own.
  boxIn(faces, at, [middle, topM + thick - 0.08, 0], wide, 0.17, 0.3, roof.clone().multiplyScalar(0.82));
}

/** Slopes to all four sides. Its corners can bend up. */
function hipRoof(faces: Faces, at: At, { long, deep, wallM, roofM, over }: Slopes, { style: { board, liftM, roofMade }, roof }: Look): void {
  const eaveM = wallM - (over / deep) * roofM;
  const topM = wallM + roofM + THICK_M;
  const [x, z] = [long + over, deep + over];
  const ridgeM = Math.max(0.05, long - deep);
  const around = [[-x, z], [x, z], [x, -z], [-x, -z]] as const;
  const ridge = (a: number) => at(a > 0 ? ridgeM : -ridgeM, topM, 0);
  around.forEach(([a, b], i) => {
    const [c, d] = around[(i + 1) % 4]!;
    /** On the edge, at a part of the way to the next corner. */
    const edge = (part: number, up: number) => at(a + (c - a) * part, eaveM + up + (part % 1 === 0 ? liftM : 0), b + (d - b) * part);
    const parts = liftM > 0 ? [0, 0.22, 0.78, 1] : [0, 1];
    for (let k = 1; k < parts.length; k++) {
      const [from, to] = [parts[k - 1]!, parts[k]!];
      faces.face([edge(from, 0), edge(to, 0), edge(to, THICK_M), edge(from, THICK_M)], board);
      const isLong = i % 2 === 0;
      const tops = !isLong || (liftM > 0 && k === 1) ? [ridge(a)] : liftM > 0 && k === 3 ? [ridge(c)] : [ridge(c), ridge(a)];
      faces.face([edge(from, THICK_M), edge(to, THICK_M), ...tops], roof, roofMade);
    }
  });
  faces.face(around.map(([a, b]) => at(a, eaveM, b)).reverse(), board);
  boxIn(faces, at, [0, topM - 0.1, 0], 2 * ridgeM + 0.5, liftM > 0 ? 0.34 : 0.16, 0.32, roof.clone().multiplyScalar(0.8));
}

type Outline = readonly (readonly [half: number, up: number])[];
/** The end of a house above its roof: how wide, as part of the house, and how high, as part of the roof. */
const STEPS: Outline = [1, 0.8, 0.6, 0.4, 0.2].flatMap((half, i) => [[half, i * 0.215], [half, (i + 1) * 0.215]] as const);
const CURVES: Outline = [[1, 0], [1, 0.1], [0.9, 0.15], [0.78, 0.26], [0.72, 0.42], [0.7, 0.52], [0.56, 0.55], [0.5, 0.66], [0.47, 0.82], [0.38, 0.97], [0.24, 1.07], [0.08, 1.11]];

function topWall(faces: Faces, at: At, { long, deep, wallM, roofM }: Slopes, side: number, outline: Outline, color: Color, made: number): void {
  const place = (out: number, half: number, up: number, across: number) => at(side * (long + out), wallM - 0.1 + up * (roofM + 0.45), side * across * (half * deep + 0.08));
  const [out, back] = [0.12, -0.22];
  for (let i = 1; i < outline.length; i++) {
    const [[a, low], [b, high]] = [outline[i - 1]!, outline[i]!];
    if (high > low) {
      faces.face([place(out, a, low, 1), place(out, a, low, -1), place(out, b, high, -1), place(out, b, high, 1)], color, made + NO_WINDOWS);
      faces.face([place(back, a, low, -1), place(back, a, low, 1), place(back, b, high, 1), place(back, b, high, -1)], color, made + NO_WINDOWS);
    }
    faces.face([place(back, a, low, 1), place(out, a, low, 1), place(out, b, high, 1), place(back, b, high, 1)], STONE);
    faces.face([place(out, a, low, -1), place(back, a, low, -1), place(back, b, high, -1), place(out, b, high, -1)], STONE);
  }
  const [half, up] = outline.at(-1)!;
  faces.face([place(out, half, up, 1), place(out, half, up, -1), place(back, half, up, -1), place(back, half, up, 1)], STONE);
}

/** A porch along the front, below the roof of the house, on every floor. */
function veranda(faces: Faces, at: At, { long, deep, wallM, footM, floors }: { long: number; deep: number; wallM: number; footM: number; floors: number }, color: Color): void {
  const middle = deep - VERANDA.deepM / 2;
  boxIn(faces, at, [0, -footM, middle], 2 * long, footM + 0.06, VERANDA.deepM, STONE, PLANKS);
  faces.face([at(-long, wallM, deep), at(-long, wallM, deep - VERANDA.deepM), at(long, wallM, deep - VERANDA.deepM), at(long, wallM, deep)], color);
  const posts = Math.max(2, Math.round((2 * long) / VERANDA.postsM));
  for (let i = 0; i <= posts; i++) boxIn(faces, at, [((i / posts) * 2 - 1) * (long - 0.08), 0, deep - 0.1], 0.14, wallM, 0.14, color);
  boxIn(faces, at, [0, wallM - 0.28, deep - 0.1], 2 * long, 0.28, 0.1, color);
  for (let floor = 0; floor < floors; floor++) {
    const up = floor * FLOOR_M;
    if (floor > 0) boxIn(faces, at, [0, up - 0.08, middle], 2 * long, 0.16, VERANDA.deepM, color);
    // The rail leaves room for the way in.
    const door = floor === 0 ? 0.7 : 0;
    for (const side of [-1, 1]) {
      const wide = long - door;
      for (const [y, high] of [[0.86, 0.07], [0.16, 0.05]] as const) boxIn(faces, at, [side * (door + wide / 2), up + y, deep - 0.1], wide, high, 0.07, color);
      const bars = Math.round(wide / 0.45);
      for (let i = 0; i < bars; i++) boxIn(faces, at, [side * (door + ((i + 0.5) / bars) * wide), up + 0.2, deep - 0.1], 0.045, 0.68, 0.045, color);
    }
  }
}

interface OnRoof { deep: number; roofM: number; onRoof: (side: number) => number }

/** A small window with a roof of its own. `side` is 1 or -1. */
function dormer(faces: Faces, at: At, along: number, side: number, { deep, roofM, onRoof }: OnRoof, wall: Color, { style, roof }: Look): void {
  const [half, front] = [0.72, 0.62 * deep];
  const low = onRoof(front) - 0.1;
  const [eave, top] = [low + 1.1, low + 1.55];
  const place = (a: number, up: number, away: number) => at(along + a * side, up, away * side);
  const roofAt = (up: number) => Math.max(0, ((onRoof(0) - up) / roofM) * deep); // how far from the ridge the large roof is this high
  faces.face([place(-half, low, front), place(half, low, front), place(half, eave, front), place(0, top, front), place(-half, eave, front)], wall);
  for (const s of [1, -1]) {
    const cheek = [place(s * half, low, front), place(s * half, eave, roofAt(eave)), place(s * half, eave, front)];
    faces.face(s > 0 ? cheek : cheek.reverse(), wall);
    const [edge, down] = [half + 0.18, eave - 0.1];
    const slope = [place(s * edge, down, front + 0.2), place(s * edge, down, roofAt(down)), place(0, top + 0.03, roofAt(top)), place(0, top + 0.03, front + 0.2)];
    faces.face(s > 0 ? slope : slope.reverse(), roof, style.roofMade);
  }
  boxIn(faces, at, [along, low + 0.18, side * front], 0.98, 0.92, 0.1, WHITE);
  for (const s of [-0.22, 0.22]) boxIn(faces, at, [along + s, low + 0.25, side * front], 0.36, 0.76, 0.14, GLASS);
}

/** A window that lies in the roof. */
function skylight(faces: Faces, at: At, along: number, middle: number, side: number, onRoof: (side: number) => number): void {
  for (const [half, long, up, color] of [[0.42, 0.6, 0.05, ZINC], [0.34, 0.5, 0.075, GLASS]] as const) {
    const corner = (a: number, b: number) => at(along + a * half * side, onRoof(middle + b * long * side) + up, middle + b * long * side);
    faces.face([corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)], color);
  }
}

/** On the side of a building to which `side` counts. With `flowers`, they hang over its front. */
function balcony(faces: Faces, at: At, [along, up, side]: readonly [number, number, number], long: number, color: Color, flowers?: Color): void {
  const deep = 1.05;
  boxIn(faces, at, [along, up - 0.05, side + deep / 2], long, 0.14, deep, color.clone().multiplyScalar(0.8));
  boxIn(faces, at, [along, up + 0.18, side + deep - 0.05], long, 0.68, 0.05, color, PLANKS);
  boxIn(faces, at, [along, up + 0.92, side + deep - 0.05], long, 0.08, 0.1, color);
  for (const end of [-1, 1]) boxIn(faces, at, [along + end * (long / 2 - 0.03), up + 0.18, side + deep / 2], 0.05, 0.8, deep, color, PLANKS);
  if (!flowers) return;
  const pots = Math.max(2, Math.round(long / 1.5));
  for (let i = 0; i < pots; i++) boxIn(faces, at, [along + ((i + 0.5) / pots - 0.5) * long, up + 0.72, side + deep + 0.07], 0.85, 0.24 + 0.08 * (i % 3), 0.24, flowers);
}

/** A building with its real outline and a flat roof. `isHouse` for a small one, in a place where houses have flat roofs. */
function block(faces: Faces, box: Box, { corners, floors: realFloors }: Building, footM: number, look: Look, isHouse: boolean): void {
  const { style, wall, made, some } = look;
  const outline = corners.map(({ east, north }) => new Vector3(east - box.east, 0, box.north - north));
  const floors = Math.min(isHouse ? style.mostFloors : 99, realFloors);
  const wallM = floors * FLOOR_M + 0.4;
  const attic = look.front === "paris" && floors > 3 ? style.city.attic : undefined;
  if (attic) {
    wallsAround(faces, outline, -footM, wallM - FLOOR_M, look, wall, made, false);
    wallsAround(faces, outline, wallM - FLOOR_M, wallM, { ...look, front: "usual" }, attic, made, false);
  } else wallsAround(faces, outline, -footM, wallM, look, wall, made, !isHouse);
  const flat = outline.map(({ x, z }) => new Vector2(x, -z));
  for (const triangle of ShapeUtils.triangulateShape(flat, [])) {
    const places = triangle.map((i) => outline[i]!.clone().setY(wallM)) as [Vector3, Vector3, Vector3];
    const isUp = places[1].clone().sub(places[0]).cross(places[2].clone().sub(places[0])).y > 0;
    faces.face(isUp ? places : places.reverse(), FLAT, GRAVEL);
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const width = a.distanceTo(b);
    if (width < 0.5) return;
    // Along this wall, up, and out of it.
    const [along, middle] = [b.clone().sub(a).divideScalar(width), a.clone().lerp(b, 0.5)];
    const at: At = (x, up, out) => new Vector3(middle.x + along.x * x - along.z * out, up, middle.z + along.z * x + along.x * out);
    if (isHouse) {
      // The wall goes on above the roof.
      boxIn(faces, at, [0, wallM - 0.02, -0.13], width, 0.62, 0.3, wall, WALLS.plaster + NO_WINDOWS);
      if (style.hasBeams) for (let k = 1, count = Math.round(width / 1.1); k < count; k++) boxIn(faces, at, [(k / count - 0.5) * width, wallM - 0.42, 0.1], 0.19, 0.19, 0.55, TIMBER);
    } else {
      boxIn(faces, at, [0, wallM - 0.12, -0.05], width + 0.2, 0.5, 0.4, attic ?? STONE); // the edge of the roof
      if (look.front && look.front !== "glass") boxIn(faces, at, [0, (attic ? wallM - FLOOR_M : wallM - 0.5) - 0.1, 0.08], width + 0.3, 0.28, 0.55, wall.clone().multiplyScalar(1.06));
    }
    if (isHouse ? width > 5 && i % 2 === 0 && some % 3 > 0 && style.balcony : !look.front && width > 9 && some % 3 > 0 && made !== WALLS.brick) {
      const color = isHouse ? style.balcony!.color : some % 3 === 1 ? WHITE : TIMBER;
      for (let floor = 1; floor < Math.min(floors, 6); floor++) balcony(faces, at, [0, floor * FLOOR_M, 0], isHouse ? Math.min(3.2, width - 2) : width - 3, color);
    }
  });
}

/** Round its middle: pairs of how wide and how high, both times half the width of a tower. */
const ONION = [[1.12, 0], [0.86, 0.3], [1.02, 0.75], [1.2, 1.25], [1.14, 1.7], [0.8, 2.2], [0.36, 2.65], [0.17, 3], [0.24, 3.2], [0.02, 3.7]] as const;

/** Stands at one end of a church. */
function tower(faces: Faces, box: Box, footM: number, heightM: number, { style, roof, some }: Look): void {
  const { tower: kind, towerColor: color, towerMade } = style.church;
  const made = WALLS[towerMade] + NO_WINDOWS;
  const isSmall = kind === "small";
  const place = placesIn(box);
  const half = isSmall ? Math.min(1.7, Math.max(1.1, box.deep * 0.16)) : Math.min(3.2, Math.max(1.6, box.deep * 0.25));
  const middle: At = (a, up, b) => place(box.long / 2 - half * (isSmall ? 1.4 : 0.6) + a, up, b);
  const topM = heightM + (isSmall ? 4.5 : kind === "battlement" ? 6 : 9);
  const walls = [[-half, half], [half, half], [half, -half], [-half, -half]] as const;
  const top = (wide: number, highM: number, over: Color, material: number) => walls.forEach(([a, b], i) => {
    const [c, d] = walls[(i + 1) % 4]!;
    faces.face([middle(a * wide, topM, b * wide), middle(c * wide, topM, d * wide), middle(0, topM + highM, 0)], over, material);
  });
  walls.forEach(([a, b], i) => {
    const [c, d] = walls[(i + 1) % 4]!;
    faces.face([middle(a, -footM, b), middle(c, -footM, d), middle(c, topM, d), middle(a, topM, b)], color, made);
    // Where the bells hang.
    const [x, z] = [(a + c) / 2, (b + d) / 2];
    const [wide, high] = [half * 0.62, half * 1.05];
    boxIn(faces, middle, [x, topM - high - half * 0.45, z], x === 0 ? wide : 0.12, high, x === 0 ? 0.12 : wide, GLASS);
  });
  if (kind === "spire") top(1.12, 5 + half * 2.6, roof, style.roofMade);
  else if (kind === "small") {
    top(1.18, 3 + half * 2.4, some % 2 ? roof : COPPER, style.roofMade);
  } else if (kind === "bells") {
    boxIn(faces, middle, [0, topM - 0.2, 0], half * 2.3, 0.35, half * 2.3, color, made);
    top(1.15, half * 0.95 + 0.2, roof, TILES);
  } else if (kind === "onion") {
    const SIDES = 10;
    for (let i = 1; i < ONION.length; i++) {
      const at = (row: number, k: number) => middle(ONION[row]![0] * half * Math.sin((k / SIDES) * 2 * Math.PI), topM + ONION[row]![1] * half * 0.95, ONION[row]![0] * half * Math.cos((k / SIDES) * 2 * Math.PI));
      for (let k = 0; k < SIDES; k++) faces.face([at(i - 1, k), at(i - 1, k + 1), at(i, k + 1), at(i, k)], COPPER);
    }
  } else {
    faces.face(walls.map(([a, b]) => middle(a, topM, b)), FLAT, GRAVEL);
    const [size, part] = [half * 0.42, half * 0.79];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a !== 0 || b !== 0) boxIn(faces, middle, [a * part, topM - 0.05, b * part], size, 0.9, size, color, made);
  }
}
