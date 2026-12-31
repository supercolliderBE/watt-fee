// SPDX-License-Identifier: AGPL-3.0-or-later
import { BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, PlaneGeometry } from "three";
import type { Sign } from "../world/roadside.ts";
import { drawAnimal } from "./animals.ts";
import { lampLit } from "./lamps.ts";
import { picture, write } from "./picture.ts";
import { shiny } from "./shine.ts";

// Models look along x, and their fronts are for a rider who comes from behind.

type Colors = readonly [paper: string, ink: string];

/** What signs look like in a country: in the style of the real ones, not copies of them. */
export interface SignStyle {
  /** Every kilometre. `stone` is a white stone with a yellow top. */
  distance: Colors | "stone";
  top: Colors;
  /** What it says at the top of a climb. */
  topWord: string;
  /** Warnings: a white or yellow triangle with a red edge, or a yellow diamond. */
  warning: "triangle" | "yellowTriangle" | "diamond";
  bend: Colors;
  /** Where a village begins. Its edge has a colour of its own. */
  place: { colors: Colors; edge: string; isCapitals?: boolean; hasIrish?: boolean };
}

export const [TEAL, YELLOW, DARK] = ["#127a7d", "#f2b632", "#1c2733"];
const [WHITE, RED, BLUE, GREEN, BROWN, BLACK, AMBER] = ["#f4f4f0", "#c22f2a", "#1f5f99", "#1c6b45", "#6b4527", "#17191c", "#f5c21b"];

const [SKY, TOWN_YELLOW] = ["#2f9fe0", "#f5d013"];
const dark = (paper: string, isCapitals = false): SignStyle["place"] => ({ colors: [paper, BLACK], edge: BLACK, isCapitals });
const light = (paper: string): SignStyle["place"] => ({ colors: [paper, WHITE], edge: WHITE });

const USUAL: SignStyle = { distance: [BLUE, WHITE], top: [TEAL, WHITE], topWord: "TOP", warning: "triangle", bend: [WHITE, RED], place: dark(WHITE) };
const AMERICAN: Partial<SignStyle> = { distance: [GREEN, WHITE], top: [BROWN, WHITE], topWord: "SUMMIT", warning: "diamond", bend: [AMBER, BLACK], place: light(GREEN) };
const OWN: Record<string, Partial<SignStyle>> = {
  France: { distance: "stone", top: [WHITE, DARK], topWord: "SOMMET", bend: [BLUE, WHITE], place: { colors: [WHITE, BLACK], edge: RED, isCapitals: true } },
  Italy: { top: [BROWN, WHITE], topWord: "CIMA", bend: [BLACK, WHITE], place: dark(WHITE, true) },
  Switzerland: { distance: [WHITE, DARK], top: [BLUE, WHITE], topWord: "GIPFEL", bend: [BLACK, WHITE], place: light(BLUE) },
  Austria: { distance: [WHITE, DARK], top: [WHITE, DARK], topWord: "GIPFEL", place: { colors: [WHITE, BLACK], edge: SKY } },
  Germany: { distance: [WHITE, DARK], top: [AMBER, BLACK], topWord: "GIPFEL", place: dark(TOWN_YELLOW) },
  Slovenia: { top: [AMBER, BLACK], topWord: "VRH", place: dark(TOWN_YELLOW) },
  Spain: { distance: [WHITE, DARK], top: [BROWN, WHITE], topWord: "CIMA", bend: [BLUE, WHITE], place: { colors: [WHITE, BLACK], edge: RED, isCapitals: true } },
  Colombia: { distance: [WHITE, DARK], top: [GREEN, WHITE], topWord: "ALTO", warning: "diamond", bend: [AMBER, BLACK], place: light(GREEN) },
  "United Kingdom": { distance: [WHITE, DARK], top: [BROWN, WHITE], topWord: "SUMMIT", bend: [BLACK, WHITE] },
  Norway: { distance: [AMBER, BLACK], top: [AMBER, BLACK], topWord: "TOPPEN", warning: "yellowTriangle", bend: [BLACK, AMBER], place: light(BLUE) },
  Japan: { top: [BLUE, WHITE], topWord: "頂上", warning: "diamond", bend: [AMBER, BLACK], place: light(BLUE) },
  Svalbard: { distance: [AMBER, BLACK], top: [AMBER, BLACK], topWord: "TOPPEN", bend: [BLACK, AMBER], place: light(BLUE) },
  Antarctica: { distance: [GREEN, WHITE], topWord: "TOP", warning: "diamond", bend: [AMBER, BLACK] },
  "South Africa": { distance: [GREEN, WHITE], top: [BROWN, WHITE], topWord: "SUMMIT", place: light(GREEN) },
  Ireland: { distance: [WHITE, DARK], top: [BROWN, WHITE], topWord: "SUMMIT", warning: "diamond", bend: [AMBER, BLACK], place: { ...dark(WHITE, true), hasIrish: true } },
  Portugal: { distance: [WHITE, DARK], top: [BROWN, WHITE], topWord: "ALTO", bend: [BLACK, WHITE] },
  Netherlands: { place: light(BLUE) },
  Sweden: { warning: "yellowTriangle", place: light(BLUE) },
  Luxembourg: { place: dark(TOWN_YELLOW, true) },
  "United States": AMERICAN, Canada: AMERICAN, Australia: AMERICAN, "New Zealand": AMERICAN,
};

export const signStyleOf = (country: string | undefined): SignStyle => ({ ...USUAL, ...OWN[country ?? ""] });

const metalOf = () => shiny(lampLit(new MeshLambertMaterial({ color: 0x9aa1a6 })), "front = 0.25; rough = 0.45;");

export function signModel(sign: Sign, style: SignStyle): Group {
  if (sign.kind === "distance" && style.distance === "stone") return kilometreStone(sign.km);
  if (sign.kind === "descent") return warning(sign, style.warning);
  if (sign.kind === "animal") return warning(sign, style.warning);
  if (sign.kind === "place") return placeSign(sign, style.place);
  if (sign.kind === "top" && sign.name) return nameBoard([...linesOf(sign.name), `${sign.heightM.toFixed(0)} m`], style.top, style.top[1], false);
  const [width, height] = { distance: [1.1, 0.75], climb: [1.9, 1.25], top: [1.5, 1], bend: [0.9, 0.9] }[sign.kind] as [number, number];
  const [w, h] = [width * 256, height * 256];
  const front = picture(w, h, (pen) => {
    const [paper, ink] = sign.kind === "climb" ? [YELLOW, DARK] : style[sign.kind] as Colors;
    pen.fillStyle = ink;
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = paper;
    pen.fillRect(9, 9, w - 18, h - 18);
    const form = (corners: [number, number][]) => fill(pen, ink, corners.map(([x, y]) => [x * w, y * h]));
    if (sign.kind === "distance") write(pen, `${sign.km} km`, w / 2, h * 0.53, 104, ink, w * 0.84);
    else if (sign.kind === "climb") {
      form([[0.1, 0.46], [0.9, 0.46], [0.9, 0.12]]);
      write(pen, `${(sign.lengthM / 1000).toFixed(1)} km`, w / 2, h * 0.61, 84, ink);
      write(pen, `${sign.percent.toFixed(0)} % average`, w / 2, h * 0.84, 56, ink);
    } else if (sign.kind === "top") {
      write(pen, style.topWord, w / 2, h * 0.34, 104, ink, w * 0.86);
      write(pen, `${sign.heightM.toFixed(0)} m`, w / 2, h * 0.73, 72, ink);
    } else {
      const way = (x: number) => (sign.isLeft ? 1 - x : x);
      form([[way(0.22), 0.12], [way(0.48), 0.12], [way(0.82), 0.5], [way(0.48), 0.88], [way(0.22), 0.88], [way(0.54), 0.5]]);
    }
  });
  const metal = metalOf();
  const middle = sign.kind === "bend" ? 1.35 : 1.6 + height / 2;
  const board = new Mesh(new BoxGeometry(0.04, height, width), [metal, front, metal, metal, metal, metal]);
  board.position.y = middle;
  const group = new Group().add(board);
  for (const side of width > 1.2 ? [-1, 1] : [0]) group.add(pole(middle + height / 2, side * width * 0.35, metal));
  return group;
}

/** Names in two or three languages get a line for each, as on the real signs. */
export const linesOf = (name: string) => name.split(/\s+[-–|]\s+|\s*\/\s*/).filter(Boolean).slice(0, 3);

function placeSign({ name, latin, irish, isEnd }: Extract<Sign, { kind: "place" }>, { colors, edge, isCapitals, hasIrish }: SignStyle["place"]): Group {
  const own = linesOf(name).map((line) => (isCapitals ? line.toLocaleUpperCase() : line));
  const isIrish = irish !== undefined && hasIrish === true; // the map also has Irish names for places elsewhere
  return nameBoard([...(isIrish ? [irish] : []), ...own, ...(latin ? [latin] : [])], colors, isEnd && edge === RED ? BLACK : edge, isEnd, isIrish);
}

/** A board that is as large as its lines need. With `isEnd`, a red line goes through it. */
function nameBoard(lines: string[], [paper, ink]: Colors, edge: string, isEnd: boolean, isFirstItalic = false): Group {
  const [PER_M, LINE_M] = [200, 0.46]; // larger than real ones, to be read from a bike on a screen
  const width = Math.min(3.4, Math.max(1.8, 0.5 + 0.27 * Math.max(...lines.map((line) => line.length))));
  const height = 0.36 + LINE_M * lines.length;
  const [w, h] = [width * PER_M, height * PER_M];
  const front = picture(w, h, (pen) => {
    pen.fillStyle = paper;
    pen.fillRect(0, 0, w, h);
    lines.forEach((line, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * LINE_M * PER_M;
      write(pen, line, w / 2, y + 4, 76, ink, w - 64, isFirstItalic && i === 0);
    });
    pen.lineWidth = 10;
    pen.strokeStyle = edge;
    pen.strokeRect(11, 11, w - 22, h - 22);
    if (isEnd) {
      pen.lineWidth = 15;
      pen.strokeStyle = RED;
      pen.beginPath();
      pen.moveTo(18, h - 18);
      pen.lineTo(w - 18, 18);
      pen.stroke();
    }
  });
  const metal = metalOf();
  const middle = 1.4 + height / 2;
  const plate = new Mesh(new BoxGeometry(0.04, height, width), [metal, front, metal, metal, metal, metal]);
  plate.position.y = middle;
  return new Group().add(plate, ...[-1, 1].map((side) => pole(middle + height / 2, side * width * 0.36, metal)));
}

function pole(topM: number, side: number, metal: MeshLambertMaterial): Mesh {
  const mesh = new Mesh(new CylinderGeometry(0.035, 0.035, topM + 0.3, 8), metal);
  mesh.position.set(0.06, (topM - 0.3) / 2, side);
  return mesh;
}

/** A filled form through corners. */
function fill(pen: CanvasRenderingContext2D, color: string, corners: [x: number, y: number][]): void {
  pen.fillStyle = color;
  pen.beginPath();
  for (const [x, y] of corners) pen.lineTo(x, y);
  pen.fill();
}

/** Warns for a steep descent, with a slope and how steep it is, or for animals. */
function warning(sign: Extract<Sign, { kind: "descent" | "animal" }>, kind: SignStyle["warning"]): Group {
  const SIZE = 384;
  const isDiamond = kind === "diamond";
  const corners = isDiamond ? 4 : 3;
  const radius = isDiamond ? 0.78 : 0.86;
  /** The outline of the board, smaller. */
  const outline = (part: number) => Array.from({ length: corners }, (_, i): [number, number] => {
    const angle = Math.PI / 2 + (i / corners) * 2 * Math.PI;
    return [(SIZE / 2) * (1 + part * Math.cos(angle)), (SIZE / 2) * (1 - part * Math.sin(angle))];
  });
  const front = picture(SIZE, SIZE, (pen) => {
    pen.fillStyle = isDiamond ? AMBER : RED;
    pen.fillRect(0, 0, SIZE, SIZE);
    if (isDiamond) {
      fill(pen, BLACK, outline(0.93));
      fill(pen, AMBER, outline(0.87));
    } else fill(pen, kind === "triangle" ? WHITE : AMBER, outline(0.7));
    if (sign.kind === "animal") {
      const size = SIZE * (isDiamond ? 0.46 : 0.34);
      return drawAnimal(pen, sign.animal, (SIZE - size) / 2, SIZE * (isDiamond ? 0.5 : 0.515) - size / 2, size, BLACK, isDiamond || kind !== "triangle" ? AMBER : WHITE);
    }
    const [left, right, top, bottom] = isDiamond ? [0.29, 0.71, 0.27, 0.45] : [0.36, 0.64, 0.33, 0.49];
    fill(pen, BLACK, [[left * SIZE, top * SIZE], [left * SIZE, bottom * SIZE], [right * SIZE, bottom * SIZE]]);
    write(pen, `${sign.percent.toFixed(0)}%`, SIZE / 2, SIZE * (isDiamond ? 0.58 : 0.585), isDiamond ? 82 : 68, BLACK);
  });
  const metal = metalOf();
  const middle = 1.6 + radius * (isDiamond ? 1 : 0.5);
  const side = (turn: number, material: MeshLambertMaterial) => {
    const mesh = new Mesh(new CircleGeometry(radius, corners, Math.PI / 2).rotateY(turn), material);
    mesh.position.set(turn < 0 ? 0 : 0.02, middle, 0);
    return mesh;
  };
  return new Group().add(side(-Math.PI / 2, front), side(Math.PI / 2, metal), pole(middle + radius * 0.5, 0, metal));
}

/** As along the roads of France. */
function kilometreStone(km: number): Group {
  const [wide, thick, high] = [0.72, 0.34, 0.72];
  const [white, yellow] = [0xeceae2, 0xf0bf2a].map((color) => lampLit(new MeshLambertMaterial({ color }))) as [MeshLambertMaterial, MeshLambertMaterial];
  const front = picture(256, 256, (pen) => {
    pen.fillStyle = "#eceae2";
    pen.fillRect(0, 0, 256, 256);
    write(pen, String(km), 128, 104, km > 99 ? 112 : 140, DARK, 220);
    write(pen, "km", 128, 206, 62, DARK);
  });
  const put = (shape: BufferGeometry, material: MeshLambertMaterial, x: number, y: number) => {
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, 0);
    return mesh;
  };
  return new Group().add(
    put(new BoxGeometry(thick, high + 0.4, wide), white, 0, (high - 0.4) / 2),
    put(new PlaneGeometry(wide, wide).rotateY(-Math.PI / 2), front, -thick / 2 - 0.004, high / 2),
    put(new CylinderGeometry(wide / 2, wide / 2, thick + 0.01, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), yellow, 0, high),
  );
}
