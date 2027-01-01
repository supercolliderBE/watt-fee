// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferGeometry, Color, DataTexture, Float32BufferAttribute, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Vector3,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { TreeKind } from "../world/climate.ts";
import { GRASS_REACH } from "../world/generate.ts";
import type { Flower } from "./region-plants.ts";
import { randomNumbers } from "./shading.ts";

// Every plant is one shape with its colours in it. It stands at zero and, unless noted, is 1 high.

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

const TWIG_PIXELS = 256;
const SOLID = 0.004; // the corner of the picture that is fully filled, for trunks and other solid parts
const INSIDE = 0.02; // a little further up in the same corner, for the inside of a crown: it is not bark
/** Where the two twigs are in the picture: from left to right. */
const [LEAFY, NEEDLES] = [[0.025, 0.475], [0.505, 0.995]] as const;

/** A picture of two twigs, one with leaves and one with needles, clear in between. Its lightness is mixed with each plant's own colour. */
export function twigTexture(): DataTexture {
  const [width, height] = [TWIG_PIXELS * 2, TWIG_PIXELS];
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) pixels.set([190, 190, 190, 0], i * 4);
  const dot = (x: number, y: number, light: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const value = Math.min(255, light);
    pixels.set([value, value, value, 255], (Math.floor(y) * width + Math.floor(x)) * 4);
  };
  drawLeaves(dot);
  drawNeedles(dot);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) dot(x, y, 255);
  const texture = new DataTexture(pixels, width, height);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

type Dot = (x: number, y: number, light: number) => void;

function drawLeaves(dot: Dot): void {
  const random = randomNumbers(17);
  const size = TWIG_PIXELS;
  for (let leaf = 0; leaf < 95; leaf++) {
    // Leaves point away from the middle. Those drawn last lie on top, and are lighter.
    const angle = random() * 2 * Math.PI;
    const away = Math.sqrt(random()) * 0.38 * size;
    const [middleX, middleY] = [size / 2 + Math.cos(angle) * away, size / 2 + Math.sin(angle) * away];
    const turn = angle + (random() - 0.5) * 1.8;
    const long = size * (0.055 + 0.03 * random());
    const light = 150 + 75 * (leaf / 95) + 30 * random();
    for (let y = Math.floor(middleY - long); y <= middleY + long; y++) {
      for (let x = Math.floor(middleX - long); x <= middleX + long; x++) {
        const along = ((x - middleX) * Math.cos(turn) + (y - middleY) * Math.sin(turn)) / long;
        const across = ((y - middleY) * Math.cos(turn) - (x - middleX) * Math.sin(turn)) / long;
        if (Math.abs(across) >= 0.46 * (1 - along * along) * (1 - 0.25 * along)) continue;
        dot(x, y, light * (Math.abs(across) < 0.05 ? 0.88 : 1 + 0.12 * Math.sign(across)));
      }
    }
  }
}

/** A branch that starts at the left. Side twigs get shorter towards its tip, and all have needles. */
function drawNeedles(dot: Dot): void {
  const random = randomNumbers(23);
  const size = TWIG_PIXELS;
  const line = (x: number, y: number, angle: number, length: number, thick: number, light: number) => {
    for (let i = 0; i <= length * 2; i++) {
      for (let t = -thick; t <= thick; t += 0.5) {
        dot(size + x + (Math.cos(angle) * i) / 2 - Math.sin(angle) * t, y + (Math.sin(angle) * i) / 2 + Math.cos(angle) * t, light);
      }
    }
  };
  const twig = (x: number, y: number, angle: number, length: number) => {
    line(x, y, angle, length, 1, 105);
    for (let i = 2; i < length; i += 2.6) {
      const light = 135 + 85 * (i / length) + 30 * random();
      for (const side of [-1, 1]) line(x + Math.cos(angle) * i, y + Math.sin(angle) * i, angle + side * (0.75 + 0.25 * random()), 10 + 4 * random(), 0.75, light);
    }
  };
  twig(4, size / 2, 0, size - 22);
  for (let i = 0; i < 13; i++) {
    const part = i / 13;
    for (const side of [-1, 1]) twig(10 + part * (size - 50) + random() * 6, size / 2, side * (0.95 - 0.25 * part), (size * 0.5 * (1 - part) + 16) * (0.85 + 0.2 * random()));
  }
}

/** Collects triangles. Each corner has its own direction for the light, so that leaves look soft. */
export class Shape {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];

  corner(place: Vector3, normal: Vector3, color: Color, u = SOLID, v = SOLID): void {
    this.positions.push(place.x, place.y, place.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.colors.push(color.r, color.g, color.b);
    this.uvs.push(u, v);
  }

  /** The lowest part of a trunk, which gets wider where the roots begin. */
  trunk(top: Vector3, startRadius: number, endRadius: number, color: Color, endColor = color): void {
    const foot = at(0, 0.045, 0);
    this.stick(at(0, -0.03, 0), foot, startRadius * 1.75, startRadius, color);
    this.stick(foot, top, startRadius, endRadius, color, endColor);
  }

  /** A trunk or branch. */
  stick(from: Vector3, to: Vector3, startRadius: number, endRadius: number, color: Color, endColor = color): void {
    const SIDES = 7;
    const along = to.clone().sub(from).normalize();
    const side = at(along.y, -along.x, 0.01).normalize();
    const other = along.clone().cross(side);
    const round = (i: number) => side.clone().multiplyScalar(Math.cos((i / SIDES) * 2 * Math.PI)).addScaledVector(other, Math.sin((i / SIDES) * 2 * Math.PI));
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [round(i), round(i + 1)];
      const corners = [[from, a, startRadius, color], [from, b, startRadius, color], [to, a, endRadius, endColor], [to, b, endRadius, endColor]] as const;
      for (const c of [0, 2, 1, 1, 2, 3]) {
        const [middle, out, radius, tint] = corners[c]!;
        this.corner(middle.clone().addScaledVector(out, radius), out, tint);
      }
    }
  }

  /**
   * A part of a crown: a dark inside, covered by twigs that lie over each other like tiles.
   * Light and colour follow the whole crown (`crown` is its middle), so that its parts grow together. With `crownSize`, that
   * of a tree, the outline is more uneven, and it is darker inside.
   */
  leaves(middle: Vector3, radius: Vector3, crown: Vector3, twigs: number, twigSize: number, dark: Color, light: Color, random: () => number, isRound = true, crownSize?: number): void {
    const [from, to] = LEAFY;
    const inside = crownSize ? dark.clone().lerp(light, 0.13) : dark.clone().multiplyScalar(twigs > 0 ? 0.75 : 1.15);
    const ball = new IcosahedronGeometry(1, isRound && !(crownSize && twigs > 0) ? 1 : 0).getAttribute("position"); // forests have thousands of these
    const softened = (out: Vector3, place: Vector3) => out.clone().multiplyScalar(0.7).add(place.clone().sub(crown).normalize()).normalize();
    for (let i = 0; i < ball.count; i++) {
      const out = new Vector3().fromBufferAttribute(ball, i).normalize();
      const place = out.clone().multiply(radius).multiplyScalar(twigs > 0 ? (crownSize ? 0.72 : 0.66) : isRound ? 1.05 : 1.14).add(middle);
      this.corner(place, softened(out, place), twigs > 0 ? inside : dark.clone().lerp(light, 0.4 + 0.35 * out.y), SOLID, crownSize ? INSIDE : SOLID);
    }
    for (let i = 0; i < twigs; i++) {
      // Spread evenly over the ball, because gaps would show the inside.
      const up = 1 - (2 * (i + 0.5)) / twigs;
      const around = i * 2.39996 + random() * 0.5;
      const flat = Math.sqrt(1 - up * up);
      const out = at(flat * Math.cos(around), up, flat * Math.sin(around));
      const place = out.clone().multiply(radius).multiplyScalar(crownSize ? 0.82 + 0.28 * random() : 0.84 + 0.2 * random()).add(middle);
      const faces = out.clone().addScaledVector(randomDirection(random), 0.55).normalize();
      const side = faces.clone().cross(randomDirection(random)).normalize().multiplyScalar(twigSize * (0.8 + 0.45 * random()));
      const other = faces.clone().cross(side);
      const normal = softened(out, place);
      const color = dark.clone().lerp(light, Math.min(1, Math.max(0, 0.45 + 0.4 * normal.y + 0.35 * (random() - 0.5))));
      // Less light comes to twigs that lie deep between the others.
      if (crownSize) color.multiplyScalar(Math.min(1.08, 0.5 + 0.62 * (place.distanceTo(crown) / crownSize)));
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
        this.corner(place.clone().addScaledVector(side, u * 2 - 1).addScaledVector(other, v * 2 - 1), normal, color, from + (to - from) * u, 0.05 + 0.9 * v);
      }
    }
  }

  /** Flowers spread over a part of a crown. */
  blossoms(middle: Vector3, radius: Vector3, count: number, size: number, color: Color, random: () => number): void {
    for (let i = 0; i < count; i++) {
      const up = 1 - (1.35 * (i + 0.5)) / count; // hardly any below
      const around = i * 2.39996 + random();
      const flat = Math.sqrt(1 - up * up);
      const out = at(flat * Math.cos(around), up, flat * Math.sin(around));
      const place = out.clone().multiply(radius).add(middle);
      const side = at(-out.z, 0.01, out.x).normalize();
      const other = out.clone().cross(side);
      const tint = color.clone().multiplyScalar(0.8 + 0.3 * random());
      const edge = (n: number) => place.clone().addScaledVector(side, size * Math.cos((n / 5) * 2 * Math.PI)).addScaledVector(other, size * Math.sin((n / 5) * 2 * Math.PI));
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]] as const) for (const n of [a, b, c]) this.corner(edge(n), out, tint);
    }
  }

  /** A ring of branches with needles. They hang, and those that `bend` lift their tips again. No two are as long. */
  branches(topY: number, tipY: number, radius: number, count: number, dark: Color, light: Color, random: () => number, bend: boolean): void {
    const start = random() * 6;
    for (let i = 0; i < count; i++) {
      const angle = start + ((i + (random() - 0.5) * 0.7) / count) * 2 * Math.PI;
      const out = at(Math.cos(angle), 0, Math.sin(angle));
      const long = radius * (0.72 + 0.46 * random());
      const wide = at(-out.z, (random() - 0.5) * 0.9, out.x).normalize().multiplyScalar(Math.max(long * 0.46, (radius * 2.3) / count));
      // Each comes out of the trunk at its own height, or one would see floors.
      const higher = (random() - 0.5) * 0.045;
      const [foot, tip] = [at(0, topY + higher, 0), out.clone().multiplyScalar(long).setY(tipY + higher + (random() - 0.5) * 0.03)];
      const color = light.clone().multiplyScalar(0.78 + 0.42 * random());
      const half = foot.clone().lerp(tip, 0.6);
      half.y -= 0.16 * long;
      const places = bend ? [foot, half, tip] : [foot, tip];
      const ends = bend ? [0, 0.6, 1] : [0, 1];
      for (let part = 1; part < places.length; part++) {
        for (const [c, side] of [[part - 1, -1], [part, -1], [part, 1], [part - 1, -1], [part, 1], [part - 1, 1]] as const) {
          const end = ends[c]!;
          const normal = out.clone().addScaledVector(wide.clone().normalize(), side * 0.5).setY(0.65).normalize();
          this.corner(places[c]!.clone().addScaledVector(wide, side), normal, dark.clone().lerp(color, end ** 1.4), NEEDLES[0] + (NEEDLES[1] - NEEDLES[0]) * end, 0.5 + 0.5 * side);
        }
      }
    }
  }

  /** A leaf of a palm: it rises, and then hangs. Both halves hang from its middle. Without `hasPicture`, it is a solid blade. */
  frond(foot: Vector3, angle: number, long: number, rise: number, dark: Color, light: Color, hasPicture: boolean): void {
    const out = at(Math.cos(angle), 0, Math.sin(angle));
    const across = at(-out.z, 0, out.x);
    const PARTS = 4;
    const middles = Array.from({ length: PARTS + 1 }, (_, i) => {
      const part = i / PARTS;
      return foot.clone().addScaledVector(out, long * (part - 0.14 * part ** 3)).add(at(0, long * (rise * part - (0.5 + 0.55 * rise) * part ** 2.2), 0));
    });
    const wideAt = (i: number) => long * (hasPicture ? 0.3 : 0.17 * Math.sin(Math.PI * (0.12 + 0.86 * (i / PARTS))));
    for (let i = 1; i <= PARTS; i++) {
      for (const side of [-1, 1]) {
        const place = (row: number, isEdge: boolean) => (isEdge ? middles[row]!.clone().addScaledVector(across, side * wideAt(row)).add(at(0, -0.38 * wideAt(row), 0)) : middles[row]!);
        for (const [row, isEdge] of [[i - 1, false], [i, false], [i, true], [i - 1, false], [i, true], [i - 1, true]] as const) {
          const normal = out.clone().multiplyScalar(0.35).addScaledVector(across, side * 0.45).setY(0.8).normalize();
          const color = dark.clone().lerp(light, 0.25 + 0.65 * (row / PARTS) - (isEdge ? 0 : 0.12));
          if (hasPicture) this.corner(place(row, isEdge), normal, color, NEEDLES[0] + (NEEDLES[1] - NEEDLES[0]) * (row / PARTS), 0.5 + (isEdge ? 0.5 * side : 0));
          else this.corner(place(row, isEdge), normal, color, SOLID, INSIDE);
        }
      }
    }
  }

  /** One layer of a spruce that is far away. */
  skirt(topY: number, bottomY: number, radius: number, branches: number, dark: Color, light: Color, random: () => number): void {
    const turn = random() * 6;
    const rim = Array.from({ length: branches * 2 }, (_, i) => {
      const angle = turn + ((i + (random() - 0.5) * 0.5) / (branches * 2)) * 2 * Math.PI;
      const isTip = i % 2 === 0;
      const reach = radius * (isTip ? 0.9 + 0.25 * random() : 0.62);
      return { isTip, out: at(Math.cos(angle), 0.55, Math.sin(angle)).normalize(), place: at(Math.cos(angle) * reach, bottomY + (isTip ? -0.012 : 0.025), Math.sin(angle) * reach) };
    });
    const top = at(0, topY, 0);
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % rim.length]!;
      const middle = a.out.clone().add(b.out).normalize();
      this.corner(top, middle, dark);
      this.corner(b.place, b.out, b.isTip ? light : dark);
      this.corner(a.place, a.out, a.isTip ? light : dark);
    });
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    return mergeVertices(geometry); // most corners belong to several triangles
  }
}

function randomDirection(random: () => number): Vector3 {
  return at(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
}

/**
 * A tree of one kind. `detail` is 2 from close by, 1 for further away and 0 for the horizon. Each seed gives another tree,
 * with the same outline at every distance.
 */
export function treeShape(kind: TreeKind, detail: 0 | 1 | 2, seed: number, isRound = detail === 2): BufferGeometry {
  const outline = randomNumbers(seed); // for what can be seen from far away
  const random = randomNumbers(seed + 100);
  const shape = new Shape();
  /** Further away, fewer but larger twigs cover the same crown. */
  const twigs = (count: number) => Math.round(count * [0, 0.45, 1][detail]!);
  const twigSize = (size: number) => size * (detail === 1 ? 1.4 : 1);
  if (kind === "spruce" || kind === "cedar") {
    // The Japanese cedar is slender, with a red trunk that is bare at the foot.
    const isCedar = kind === "cedar";
    const [dark, light] = isCedar ? [new Color(0x21401f), new Color(0x7a9a48)] : [new Color(0x1a3822), new Color(0x6a9a55)];
    shape.trunk(at(0, 0.9, 0), isCedar ? 0.0145 : 0.018, 0.004, new Color(isCedar ? 0x6b4a3a : 0x5a4232));
    const wide = isCedar ? 0.115 + 0.03 * outline() : 0.185 + 0.045 * outline();
    const layers = [4, 17, 34][detail]!;
    for (let i = 0; i < layers; i++) {
      const up = i / layers;
      const bottom = (isCedar ? 0.24 + 0.715 * up : 0.085 + 0.87 * up) + (detail > 0 ? (random() - 0.5) * 0.03 : 0);
      const radius = wide * (1 - up) ** 0.8 * (detail > 0 ? 0.78 + 0.4 * random() : 1) + 0.012;
      if (detail === 0) shape.skirt(Math.min(1, bottom + 0.3 - 0.12 * up), bottom, radius, 4, dark, light, random);
      else {
        shape.skirt(Math.min(0.97, bottom + 0.12), bottom + 0.025, radius * 0.38, 3, dark, dark, random); // so that one cannot look through it
        // Low branches hang, and high ones reach up.
        shape.branches(Math.min(1, bottom + 0.055 - 0.02 * up), bottom + 0.03 * up, radius, 5, dark, light, random, detail === 2);
      }
    }
  } else if (kind === "pine") {
    const [dark, light] = [new Color(0x2a4b31), new Color(0x86aa60)];
    const [leansX, leansZ] = [0.09 * (outline() - 0.5), 0.09 * (outline() - 0.5)];
    const bend = at(leansX, 0.5, leansZ);
    const top = at(leansX * 0.4, 0.92, leansZ * 0.4);
    shape.trunk(bend, 0.022, 0.016, new Color(0x5e463a), new Color(0xa0643f));
    shape.stick(bend, top, 0.016, 0.005, new Color(0xa0643f));
    const parts = Array.from({ length: 9 }, (_, i) => {
      const [high, angle] = [i / 8, i * 2.4 + outline() * 1.4];
      const reach = (0.12 + 0.09 * outline()) * (1 - high ** 2 * 0.9);
      const foot = bend.clone().lerp(top, high * 0.95);
      return { foot, end: at(foot.x + Math.cos(angle) * reach, foot.y + 0.035 + 0.02 * outline(), foot.z + Math.sin(angle) * reach), size: 0.68 + 0.55 * outline() };
    });
    for (const { foot, end, size } of parts) {
      if (detail > 0) shape.stick(foot, end, 0.007, 0.003, new Color(0x8a5a3c));
      shape.leaves(end, at(0.112, 0.045, 0.112).multiplyScalar(size), at(0, 0.62, 0), twigs(34), twigSize(0.043), dark, light, random, isRound, 0.26);
    }
  } else if (kind === "eucalyptus") {
    // A tall pale trunk, and open tufts of hanging grey-green leaves at the ends of the branches.
    const [dark, light] = [new Color(0x3d5644), new Color(0x9fb596)];
    const bark = new Color(0xe0d2a8);
    const fork = at(0.05 * (outline() - 0.5), 0.42 + 0.08 * outline(), 0.05 * (outline() - 0.5));
    shape.trunk(fork, 0.017, 0.013, new Color(0xb09a80), bark);
    const count = detail === 0 ? 8 : 11;
    const wide = 0.25 + 0.05 * outline();
    for (let i = 0; i < count; i++) {
      const high = i / (count - 1);
      const angle = i * 2.39996 + 0.9 * outline();
      const reach = wide * (0.55 + 0.45 * outline()) * Math.sqrt(Math.max(0.1, 1 - (high * 1.25 - 0.45) ** 2));
      const end = at(fork.x + Math.cos(angle) * reach, 0.58 + 0.35 * high, fork.z + Math.sin(angle) * reach);
      if (detail > 0) {
        const elbow = fork.clone().lerp(end, 0.55).setY(fork.y + (end.y - fork.y) * 0.72);
        shape.stick(fork, elbow, 0.009, 0.005, bark);
        shape.stick(elbow, end, 0.005, 0.002, bark);
      }
      const size = (0.06 + 0.035 * outline()) * (detail === 0 ? 1.15 : 1);
      shape.leaves(end, at(size * 1.15, size * 0.62, size * 1.15), at(0, 0.68, 0), twigs(26), twigSize(0.04), dark, light, random, isRound, wide * 1.2);
    }
  } else if (kind === "bamboo") {
    // One plant is a whole group of stems, which bend under their leaves.
    const count = [5, 8, 11][detail]!;
    for (let i = 0; i < count; i++) {
      const [angle, away] = [i * 2.39996 + outline(), 0.17 * Math.sqrt((i + 0.4) / count)];
      const out = at(Math.cos(angle), 0, Math.sin(angle));
      const high = 0.78 + 0.2 * outline();
      const [foot, half, top] = [out.clone().multiplyScalar(away).setY(-0.03), out.clone().multiplyScalar(away * 1.25).setY(high * 0.62), out.clone().multiplyScalar(away * 1.9 + 0.05).setY(high)];
      if (detail > 0) {
        shape.stick(foot, half, 0.0075, 0.006, new Color(0x7d9a45), new Color(0x9db354));
        shape.stick(half, top, 0.006, 0.002, new Color(0x9db354));
      }
      const [dark, light] = [new Color(0x4c7028), new Color(0xbdd06a)];
      for (const [part, size] of [[0.35, 0.062], [0.75, 0.056], [1.05, 0.036]] as const) shape.leaves(half.clone().lerp(top, part), at(size, size * 1.35, size), at(0, 0.6, 0), twigs(17), twigSize(0.036), dark, light, random, isRound, 0.25);
    }
  } else if (kind === "frailejon") {
    // Old leaves stay around the trunk like a coat, and the new ones are white with hair.
    const coat = new Color(0x6a5440);
    shape.stick(at(0, -0.05, 0), at(0, 0.3, 0), 0.085, 0.11, coat, new Color(0x574331));
    shape.stick(at(0, 0.3, 0), at(0, 0.64, 0), 0.11, 0.07, new Color(0x7a6248), new Color(0x8a7355));
    const count = [14, 24, 40][detail]!;
    for (let i = 0; i < count; i++) {
      const age = i / count;
      shape.frond(at(0, 0.64, 0), i * 2.39996, 0.33 - 0.06 * (1 - age), 1.5 - 1.5 * age, new Color(0x7c8c68), new Color(0xd3d9b8), false);
    }
    if (detail > 0) for (let i = 0; i < 4; i++) {
      const foot = at(0, 0.66, 0);
      const end = at(0.19 * Math.cos(i * 1.6 + 0.5), 0.93 + 0.05 * outline(), 0.19 * Math.sin(i * 1.6 + 0.5));
      shape.stick(foot, end, 0.006, 0.005, new Color(0xb9bd8c));
      shape.leaves(end, at(0.024, 0.02, 0.024), end, 0, 0, new Color(0xc79a1c), new Color(0xf2cf3a), random, false);
    }
  } else if (kind === "palm") {
    const bark = new Color(0x8a7862);
    // The trunk leans, and straightens up again.
    const [leansX, leansZ] = [0.16 * (outline() - 0.5), 0.16 * (outline() - 0.5)];
    const places = [0.045, 0.3, 0.55, 0.76].map((y, i) => at(leansX * [0, 0.55, 0.9, 1][i]!, y, leansZ * [0, 0.55, 0.9, 1][i]!));
    shape.trunk(places[0]!.clone().setY(0.05), 0.02, 0.02, bark);
    for (let i = 1; i < places.length; i++) shape.stick(places[i - 1]!, places[i]!, 0.021 - 0.002 * i, 0.019 - 0.002 * i, bark);
    const top = places.at(-1)!;
    const [dark, light] = [new Color(0x2c5a24), new Color(0x93b455)];
    const count = [12, 16, 24][detail]!;
    for (let i = 0; i < count; i++) {
      // The youngest stand up, and the oldest hang.
      const age = ((i * 0.618) % 1);
      shape.frond(top, i * 2.39996 + 0.3 * random(), 0.33 + 0.06 * random(), 1.15 - 1.25 * age, dark, light, detail > 0);
    }
    if (detail > 0) shape.leaves(top, at(0.026, 0.03, 0.026), at(0, 0.6, 0), 0, 0, new Color(0x5d5a2c), new Color(0x8f8447), random);
  } else if (kind === "cactus") {
    const [low, high] = [new Color(0x4c6a3c), new Color(0x7d9a58)];
    /** With a round top. */
    const arm = (from: Vector3, to: Vector3, radius: number) => {
      shape.stick(from, to, radius, radius, low, high);
      const along = to.clone().sub(from).normalize();
      shape.stick(to, to.clone().addScaledVector(along, radius * 0.6), radius, radius * 0.72, high);
      shape.stick(to.clone().addScaledVector(along, radius * 0.6), to.clone().addScaledVector(along, radius), radius * 0.72, 0.002, high);
    };
    arm(at(0, -0.03, 0), at(0, 0.94, 0), 0.06);
    const arms = 2 + (seed % 2); // each form has its own number
    for (let i = 0; i < arms; i++) {
      const angle = i * 2.5 + outline();
      const [y, reach, long] = [0.32 + 0.22 * outline(), 0.14 + 0.05 * outline(), 0.18 + 0.2 * outline()];
      const elbow = at(Math.cos(angle) * reach, y + 0.035, Math.sin(angle) * reach);
      shape.stick(at(0, y, 0), elbow, 0.036, 0.04, low);
      shape.stick(elbow.clone().add(at(0, -0.045, 0)), elbow.clone().add(at(0, -0.02, 0)), 0.018, 0.041, low);
      arm(elbow.clone().add(at(0, -0.02, 0)), elbow.clone().add(at(0, long, 0)), 0.041);
    }
  } else if (kind === "cypress") {
    const [dark, light] = [new Color(0x1c3420), new Color(0x587a45)];
    shape.trunk(at(0, 0.2, 0), 0.016, 0.012, new Color(0x5c4a3a));
    const wide = 0.075 + 0.02 * outline();
    const parts = detail === 0 ? 5 : 9;
    for (let i = 0; i < parts; i++) {
      const up = i / (parts - 1);
      const size = wide * (up < 0.25 ? 0.72 + 1.1 * up : 1 - ((up - 0.25) / 0.75) ** 1.7 * (detail === 0 ? 0.6 : 0.82));
      shape.leaves(at(0.012 * (outline() - 0.5), 0.13 + 0.77 * up, 0.012 * (outline() - 0.5)), at(size, detail === 0 ? 0.15 : 0.095, size), at(0, 0.4, 0), twigs(30), twigSize(0.036), dark, light, random, isRound);
    }
  } else if (kind === "umbrella") {
    const [dark, light] = [new Color(0x274a28), new Color(0x7fa552)];
    const bark = new Color(0x8c5a42);
    const fork = at(0.07 * (outline() - 0.5), 0.6, 0.07 * (outline() - 0.5));
    shape.trunk(fork, 0.026, 0.019, bark);
    shape.stick(fork, at(fork.x, 0.85, fork.z), 0.015, 0.006, bark);
    const count = detail === 0 ? 8 : 13;
    const wide = 0.27 + 0.05 * outline();
    for (let i = 0; i < count; i++) {
      // Flat below and round above, like an umbrella.
      const away = Math.sqrt((i + 0.3) / count);
      const angle = i * 2.39996 + 0.4 * outline();
      const middle = at(fork.x + Math.cos(angle) * wide * away, 0.9 - 0.1 * away ** 2 + 0.02 * outline(), fork.z + Math.sin(angle) * wide * away);
      if (detail > 0 && i % 2 === 0) shape.stick(fork, middle, 0.01, 0.003, bark);
      const size = 0.1 + 0.03 * outline();
      shape.leaves(middle, at(size, size * 0.52, size), at(0, 0.7, 0), twigs(34), twigSize(0.045), dark, light, random, isRound, wide * 1.1);
    }
  } else if (kind === "olive" || kind === "broadleaf") {
    const isOlive = kind === "olive";
    // An olive tree is low, thick and silvery. The other is the kind that gives shade in the tropics: high, wide and dense.
    const [dark, light] = isOlive ? [new Color(0x46553c), new Color(0xaab890)] : [new Color(0x1d4419), new Color(0x7eae42)];
    const bark = new Color(isOlive ? 0x77695a : 0x7a6a58);
    const fork = at(0.12 * (outline() - 0.5), isOlive ? 0.24 : 0.42, 0.12 * (outline() - 0.5));
    shape.trunk(fork, isOlive ? 0.062 : 0.032, isOlive ? 0.05 : 0.024, bark);
    const count = detail === 0 ? 8 : 13;
    shape.stick(fork, at(0, isOlive ? 0.6 : 0.74, 0), isOlive ? 0.04 : 0.02, 0.008, bark);
    const wide = isOlive ? 0.36 : 0.36 + 0.06 * outline();
    for (let i = 0; i < count; i++) {
      const away = Math.sqrt((i + 0.2) / count);
      const angle = i * 2.39996 + 0.7 * outline();
      const y = (isOlive ? 0.68 : 0.8) - (isOlive ? 0.2 : 0.16) * away ** 2 + 0.12 * (outline() - 0.5) - (i % 3 === 0 ? 0.1 : 0);
      const middle = at(Math.cos(angle) * wide * away * 0.8, y, Math.sin(angle) * wide * away * 0.8);
      if (detail > 0 && i % 2 === 0) shape.stick(fork, middle, isOlive ? 0.022 : 0.013, 0.004, bark);
      const size = (isOlive ? 0.13 : 0.125) + 0.05 * outline();
      shape.leaves(middle, at(size, size * (isOlive ? 0.85 : 0.68), size), at(0, isOlive ? 0.5 : 0.6, 0), twigs(isOlive ? 44 : 50), twigSize(isOlive ? 0.05 : 0.062), dark, light, random, isRound, wide * 1.1);
    }
  } else {
    const isOak = kind === "oak";
    const [dark, light] = isOak ? [new Color(0x2f5024), new Color(0x9dbd59)] : [new Color(0x4d702b), new Color(0xbfd670)];
    const bark = new Color(isOak ? 0x65523f : 0xd9d6cc);
    const [crownY, wide, count] = isOak ? [0.62, 0.27 + 0.05 * outline(), detail === 0 ? 9 : 14] : [0.62, 0.13 + 0.03 * outline(), detail === 0 ? 9 : 16];
    const fork = at(0.03 * (outline() - 0.5), isOak ? 0.34 : 0.5, 0.03 * (outline() - 0.5));
    shape.trunk(fork, isOak ? 0.034 : 0.017, isOak ? 0.025 : 0.012, bark);
    if (!isOak) shape.stick(fork, at(0, 0.86, 0), 0.012, 0.003, bark);
    const crown = at(0, crownY - 0.05, 0);
    // An uneven crown: large parts and small ones, with dark gaps where they meet.
    const leansTo = outline() * 6.28;
    for (let i = 0; i < count; i++) {
      const high = i / (count - 1);
      const angle = i * 2.4 + outline() * 1.1;
      const up = isOak ? -0.17 + 0.4 * high : -0.3 + 0.62 * high;
      const reach = wide * (i === count - 1 ? 0.15 : 0.5 + 0.38 * outline()) * Math.sqrt(Math.max(0.08, 1 - (up / (isOak ? 0.3 : 0.4)) ** 2)) * (1 + 0.2 * Math.cos(angle - leansTo));
      const middle = at(Math.cos(angle) * reach, crownY + up + 0.05 * (outline() - 0.5), Math.sin(angle) * reach);
      const size = (isOak ? 0.105 + 0.07 * outline() : 0.058 + 0.034 * outline()) * (detail === 0 ? 1.2 : 1);
      if (detail === 2) shape.stick(isOak ? fork : at(0, middle.y - 0.1, 0), middle, isOak ? 0.014 : 0.005, 0.003, bark);
      // The twigs of a birch hang.
      shape.leaves(middle, at(size, size * (isOak ? 0.78 : 1.55), size), crown, twigs(isOak ? 54 : 38), twigSize(isOak ? 0.057 : 0.041), dark, light, random, isRound, isOak ? wide * 1.05 : wide * 1.5);
    }
  }
  return shape.build();
}

/** `tint` is for its leaves. With `bloom`, it has flowers of that colour. */
export function bushShape(isDetailed: boolean, seed: number, tint = new Color(1, 1, 1), bloom?: Color): BufferGeometry {
  const random = randomNumbers(seed);
  const shape = new Shape();
  const [dark, light] = [new Color(0x34552a), new Color(0x8cab56)].map((color) => color.multiply(tint)) as [Color, Color];
  for (const [x, z, size] of [[0, 0, 0.55], [0.42, 0.12, 0.4], [-0.32, 0.3, 0.42], [-0.12, -0.38, 0.36]] as const) {
    const [middle, radius, crown] = [at(x, size * 0.65, z), at(size, size * 0.85, size), at(0, 0.1, 0)];
    shape.leaves(middle, radius, crown, isDetailed ? 40 : 14, isDetailed ? 0.2 : 0.3, dark, light, random);
    if (bloom) shape.blossoms(middle, radius.multiplyScalar(1.04), isDetailed ? 16 : 7, isDetailed ? 0.055 : 0.1, bloom, random);
  }
  return shape.build();
}

/** Thick pointed leaves that all come from one place. */
export function agaveShape(isDetailed: boolean): BufferGeometry {
  const random = randomNumbers(5);
  const shape = new Shape();
  const [low, high, edge] = [new Color(0x4d6a5a), new Color(0x8fae98), new Color(0xc9cf9a)];
  const count = isDetailed ? 26 : 13;
  for (let i = 0; i < count; i++) {
    const inside = i / count; // the ones in the middle stand up
    const angle = i * 2.39996;
    const out = at(Math.cos(angle), 0, Math.sin(angle));
    const across = at(-out.z, 0, out.x);
    const [reach, up] = [0.88 - 0.62 * inside, 0.34 + 0.62 * inside + 0.08 * random()];
    const place = (part: number, wide: number, lift = 0) => out.clone().multiplyScalar(0.06 + reach * part).setY(up * part ** 0.8 + lift).addScaledVector(across, wide);
    const normal = out.clone().multiplyScalar(-0.4).setY(0.9).normalize();
    const wide = isDetailed ? 0.085 : 0.13;
    // Two halves like an open book, up to a point.
    for (const side of [-1, 1]) {
      const leans = normal.clone().addScaledVector(across, -side * 0.5).normalize();
      const [foot, footEdge, middle, middleEdge, tip] = [place(0, 0), place(0, side * wide * 0.7, 0.03), place(0.5, 0), place(0.5, side * wide, 0.05), place(1, 0)];
      for (const [corner, color] of [[foot, low], [footEdge, low], [middleEdge, high], [foot, low], [middleEdge, high], [middle, high], [middle, high], [middleEdge, high], [tip, edge]] as const) shape.corner(corner, leans, color);
    }
  }
  return shape.build();
}

/** A stone with flat sides, half in the ground. It is about 2 wide. */
export function rockShape(seed: number): BufferGeometry {
  const random = randomNumbers(seed);
  const geometry = new IcosahedronGeometry(1, 1);
  const places = geometry.getAttribute("position");
  const cuts = Array.from({ length: 9 }, () => ({ out: randomDirection(random), distance: 0.55 + 0.3 * random() }));
  const place = new Vector3();
  const colors: number[] = [];
  const color = new Color();
  for (let i = 0; i < places.count; i++) {
    place.fromBufferAttribute(places, i);
    for (const { out, distance } of cuts) {
      const over = place.dot(out) - distance;
      if (over > 0) place.addScaledVector(out, -over);
    }
    places.setXYZ(i, place.x * 1.15, place.y * 0.75 + 0.15, place.z);
  }
  for (let i = 0; i < places.count; i++) colors.push(...color.set(0x8f8b82).lerp(new Color(0x7b8a55), i % 6 < 3 && places.getY(i) > 0.45 ? 0.5 : 0).toArray());
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute("uv");
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A patch of bent blades of grass, thinner towards its edge so that patches grow together. Further away, fewer but wider
 * blades look the same. Their colour only says how light they are, because each patch gets the colour of the ground.
 */
export function tuftShape(isDetailed: boolean): BufferGeometry {
  const random = randomNumbers(3);
  const shape = new Shape();
  const up = at(0, 1, 0);
  const [low, high, tip] = [new Color(0.62, 0.66, 0.6), new Color(1.05, 1.08, 1), new Color(1.42, 1.4, 1.15)];
  const dry = new Color(1.5, 1.25, 0.95);
  const blades = isDetailed ? 38 : 13;
  for (let i = 0; i < blades; i++) {
    const away = Math.sqrt((i + 0.5) / blades);
    const around = i * 2.39996 + random();
    const foot = at(Math.cos(around), 0, Math.sin(around)).multiplyScalar(away * (GRASS_REACH - 0.3));
    const leans = random() * 2 * Math.PI;
    const out = at(Math.cos(leans), 0, Math.sin(leans));
    const wide = at(-out.z, 0, out.x).multiplyScalar((isDetailed ? 0.045 : 0.1) * (0.8 + 0.5 * random()));
    const height = (0.45 + 0.65 * random()) * (1.1 - 0.45 * away);
    foot.y = -0.25; // on a slope, too, they come out of the ground
    const middle = foot.clone().addScaledVector(out, 0.1).setY(height * 0.6);
    const end = foot.clone().addScaledVector(out, 0.18 + 0.32 * random()).setY(height);
    const corners = [foot.clone().sub(wide), foot.clone().add(wide), middle.clone().addScaledVector(wide, -0.7), middle.clone().addScaledVector(wide, 0.7), end];
    const top = random() < 0.12 ? dry : tip;
    const light = 0.88 + 0.24 * random();
    const colors = [low, low, high, high, top].map((color) => color.clone().multiplyScalar(light));
    for (const c of [0, 1, 2, 2, 1, 3, 2, 3, 4]) shape.corner(corners[c]!, up, colors[c]!);
  }
  return shape.build();
}

export function flowerShape({ form, petal: petalColor, heart: heartColor }: Flower): BufferGeometry {
  const random = randomNumbers(8);
  const shape = new Shape();
  const up = at(0, 1, 0);
  const [petal, heart] = [new Color(petalColor), new Color(heartColor)];
  for (let i = 0; i < 3; i++) {
    const [x, z] = [(random() - 0.5) * 0.9, (random() - 0.5) * 0.9];
    const head = at(x * 1.2, 0.7 + 0.4 * random(), z * 1.2);
    const stem = new Color(0x567a34);
    for (const place of [at(x - 0.02, 0, z), at(x + 0.02, 0, z), head]) shape.corner(place, up, stem);
    if (form === "spike") {
      // Small flowers around the stem, fewer towards its top.
      const foot = at(x, 0, z);
      const ROWS = 6;
      for (let row = 0; row < ROWS; row++) {
        const part = row / ROWS;
        const middle = foot.clone().lerp(head, 0.45 + 0.65 * part);
        const [wide, high] = [0.1 * (1 - 0.72 * part), 0.075];
        const color = petal.clone().lerp(heart, 0.6 * part).multiplyScalar(0.85 + 0.3 * random());
        for (const turn of [0, 1, 2].map((k) => ((k + 0.5 * row) / 3) * Math.PI)) {
          const side = at(Math.cos(turn) * wide, 0, Math.sin(turn) * wide);
          for (const place of [middle.clone().sub(side), middle.clone().add(side), middle.clone().add(at(0, high, 0))]) shape.corner(place, up, color);
          for (const place of [middle.clone().sub(side), middle.clone().add(side), middle.clone().add(at(0, -high, 0))]) shape.corner(place, up, color);
        }
      }
      continue;
    }
    const tilt = at((random() - 0.5) * 0.6, 1, (random() - 0.5) * 0.6).normalize();
    const side = at(1, 0, 0).addScaledVector(tilt, -tilt.x).normalize();
    const other = tilt.clone().cross(side);
    const onEdge = (angle: number, radius: number, lift: number) => head.clone().addScaledVector(tilt, lift).addScaledVector(side, Math.cos(angle) * radius).addScaledVector(other, Math.sin(angle) * radius);
    const disc = (radius: number, lift: number, color: Color, corners: number) => {
      const edge = (n: number) => onEdge((n / corners) * 2 * Math.PI, radius, lift + radius * 0.25);
      for (let n = 0; n < corners; n++) for (const place of [head.clone().addScaledVector(tilt, lift), edge(n + 1), edge(n)]) shape.corner(place, up, color);
    };
    if (form === "large") {
      const PETALS = 5;
      for (let n = 0; n < PETALS; n++) {
        const angle = (n / PETALS) * 2 * Math.PI;
        const [left, right, tip] = [onEdge(angle - 0.55, 0.17, 0.05), onEdge(angle + 0.55, 0.17, 0.05), onEdge(angle, 0.27, 0.03)];
        const pale = petal.clone().lerp(heart, 0.25);
        for (const [place, color] of [[head, pale], [right, petal], [left, petal], [left, petal], [right, petal], [tip, petal]] as const) shape.corner(place, up, color);
      }
    } else disc(0.15, 0, petal, 7);
    disc(0.055, 0.03, heart, 5);
  }
  return shape.build();
}
