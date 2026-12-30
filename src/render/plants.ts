// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferGeometry, Color, DataTexture, Float32BufferAttribute, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Vector3,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { GRASS_REACH, type FlowerKind, type TreeKind } from "../world/generate.ts";
import { randomNumbers } from "./shading.ts";

// Every plant is one shape with its colours in it. It stands at zero and, unless noted, is 1 high.

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

const TWIG_PIXELS = 256;
const SOLID = 0.004; // the corner of the picture that is fully filled, for trunks and other solid parts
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
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) dot(x, y, 255);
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
class Shape {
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
   * Light and colour follow the whole crown (`crown` is its middle), so that its parts grow together.
   */
  leaves(middle: Vector3, radius: Vector3, crown: Vector3, twigs: number, twigSize: number, dark: Color, light: Color, random: () => number, isRound = true): void {
    const [from, to] = LEAFY;
    const inside = dark.clone().multiplyScalar(twigs > 0 ? 0.75 : 1.15);
    const ball = new IcosahedronGeometry(1, isRound ? 1 : 0).getAttribute("position"); // forests have thousands of these
    const softened = (out: Vector3, place: Vector3) => out.clone().multiplyScalar(0.7).add(place.clone().sub(crown).normalize()).normalize();
    for (let i = 0; i < ball.count; i++) {
      const out = new Vector3().fromBufferAttribute(ball, i).normalize();
      const place = out.clone().multiply(radius).multiplyScalar(twigs > 0 ? 0.66 : isRound ? 1.05 : 1.14).add(middle);
      this.corner(place, softened(out, place), twigs > 0 ? inside : dark.clone().lerp(light, 0.4 + 0.35 * out.y));
    }
    for (let i = 0; i < twigs; i++) {
      // Spread evenly over the ball, because gaps would show the inside.
      const up = 1 - (2 * (i + 0.5)) / twigs;
      const around = i * 2.39996 + random() * 0.5;
      const flat = Math.sqrt(1 - up * up);
      const out = at(flat * Math.cos(around), up, flat * Math.sin(around));
      const place = out.clone().multiply(radius).multiplyScalar(0.84 + 0.2 * random()).add(middle);
      const faces = out.clone().addScaledVector(randomDirection(random), 0.55).normalize();
      const side = faces.clone().cross(randomDirection(random)).normalize().multiplyScalar(twigSize * (0.8 + 0.45 * random()));
      const other = faces.clone().cross(side);
      const normal = softened(out, place);
      const color = dark.clone().lerp(light, Math.min(1, Math.max(0, 0.45 + 0.4 * normal.y + 0.35 * (random() - 0.5))));
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
        this.corner(place.clone().addScaledVector(side, u * 2 - 1).addScaledVector(other, v * 2 - 1), normal, color, from + (to - from) * u, 0.05 + 0.9 * v);
      }
    }
  }

  /** A ring of hanging branches with needles. */
  branches(topY: number, tipY: number, radius: number, count: number, dark: Color, light: Color, random: () => number): void {
    const start = random() * 6;
    for (let i = 0; i < count; i++) {
      const angle = start + ((i + (random() - 0.5) * 0.4) / count) * 2 * Math.PI;
      const out = at(Math.cos(angle), 0, Math.sin(angle));
      const long = radius * (0.88 + 0.24 * random());
      const wide = at(-out.z, (random() - 0.5) * 0.7, out.x).normalize().multiplyScalar(Math.max(long * 0.5, (radius * 3.4) / count));
      const [foot, tip] = [at(0, topY, 0), out.clone().multiplyScalar(long).setY(tipY + (random() - 0.5) * 0.012)];
      const color = light.clone().multiplyScalar(0.85 + 0.3 * random());
      const corners = [[foot, wide, -1, 0], [tip, wide, -1, 1], [tip, wide, 1, 1], [foot, wide, 1, 0]] as const;
      for (const c of [0, 1, 2, 0, 2, 3]) {
        const [place, beside, side, end] = corners[c]!;
        const normal = out.clone().addScaledVector(beside.clone().normalize(), side * 0.5).setY(0.65).normalize();
        this.corner(place.clone().addScaledVector(beside, side), normal, end === 1 ? color : dark, NEEDLES[0] + (NEEDLES[1] - NEEDLES[0]) * end, 0.5 + 0.5 * side);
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

/** A tree of one kind. `detail` is 2 from close by, 1 for further away and 0 for the horizon. */
export function treeShape(kind: TreeKind, detail: 0 | 1 | 2, seed: number, isRound = detail === 2): BufferGeometry {
  const random = randomNumbers(seed);
  const shape = new Shape();
  /** Further away, fewer but larger twigs cover the same crown. */
  const twigs = (count: number) => Math.round(count * [0, 0.45, 1][detail]!);
  const twigSize = (size: number) => size * (detail === 1 ? 1.4 : 1);
  if (kind === "spruce") {
    const [dark, light] = [new Color(0x1d3d25), new Color(0x5f8f50)];
    shape.stick(at(0, -0.03, 0), at(0, 0.9, 0), 0.022, 0.004, new Color(0x5a4232));
    const layers = [4, 10, 17][detail]!;
    for (let i = 0; i < layers; i++) {
      const up = i / layers;
      const bottom = 0.09 + 0.86 * up;
      const radius = 0.2 * (1 - up) ** 0.85 + 0.012;
      if (detail === 0) shape.skirt(Math.min(1, bottom + 0.3 - 0.12 * up), bottom, radius, 4, dark, light, random);
      else {
        shape.skirt(Math.min(0.97, bottom + 0.12), bottom + 0.02, radius * 0.5, 4, dark, dark, random); // so that one cannot look through it
        shape.branches(Math.min(1, bottom + 0.05 + 0.05 * (1 - up)), bottom, radius, detail === 2 ? 9 : 7, dark, light, random);
      }
    }
  } else if (kind === "pine") {
    const [dark, light] = [new Color(0x2d5033), new Color(0x7ba05c)];
    shape.stick(at(0, -0.03, 0), at(0.02, 0.5, 0.01), 0.026, 0.018, new Color(0x5e463a), new Color(0xa0643f));
    shape.stick(at(0.02, 0.5, 0.01), at(0, 0.9, 0), 0.018, 0.006, new Color(0xa0643f));
    for (let i = 0; i < 8; i++) {
      const up = 0.52 + 0.4 * (i / 7);
      const angle = i * 2.4 + random();
      const reach = 0.15 * (1 - ((i / 7) ** 2) * 0.85);
      const end = at(Math.cos(angle) * reach, up + 0.03, Math.sin(angle) * reach);
      if (detail > 0) shape.stick(at(0.01, up - 0.03, 0), end, 0.007, 0.003, new Color(0x8a5a3c));
      shape.leaves(end, at(0.115, 0.055, 0.115).multiplyScalar(0.8 + 0.4 * random()), at(0, 0.62, 0), twigs(34), twigSize(0.045), dark, light, random, isRound);
    }
  } else {
    const isOak = kind === "oak";
    const [dark, light] = isOak ? [new Color(0x38592a), new Color(0x93b556)] : [new Color(0x55782f), new Color(0xb5cd6a)];
    const bark = new Color(isOak ? 0x5d4a3a : 0xd9d6cc);
    const [crownY, wide, blobs] = isOak ? [0.6, 0.27, 10] : [0.62, 0.14, 15];
    shape.stick(at(0, -0.03, 0), at(0.01, crownY - 0.12, 0), isOak ? 0.042 : 0.02, isOak ? 0.028 : 0.014, bark);
    if (!isOak && detail > 0) for (let i = 0; i < 6; i++) shape.stick(at(0, 0.05 + i * 0.065, 0), at(0, 0.058 + i * 0.065, 0), 0.0215 - i * 0.0009, 0.0213 - i * 0.0009, new Color(0x3a3733));
    for (let i = 0; i < blobs; i++) {
      const angle = i * 2.4 + random() * 0.8;
      const up = isOak ? -0.12 + 0.34 * (i / (blobs - 1)) : -0.26 + 0.58 * (i / (blobs - 1));
      const reach = wide * (i === blobs - 1 ? 0.1 : 0.62) * Math.sqrt(Math.max(0.1, 1 - (up / 0.42) ** 2));
      const middle = at(Math.cos(angle) * reach, crownY + up, Math.sin(angle) * reach);
      if (detail === 2) shape.stick(at(0.005, crownY - 0.17 + (isOak ? 0 : up * 0.7), 0), middle, isOak ? 0.018 : 0.008, 0.004, bark);
      const size = (isOak ? 0.155 : 0.085) * (0.85 + 0.35 * random());
      shape.leaves(middle, at(size, size * (isOak ? 0.82 : 1.15), size), at(0, crownY - 0.05, 0), twigs(isOak ? 56 : 38), twigSize(isOak ? 0.062 : 0.045), dark, light, random, isRound);
    }
  }
  return shape.build();
}

export function bushShape(isDetailed: boolean, seed: number): BufferGeometry {
  const random = randomNumbers(seed);
  const shape = new Shape();
  for (const [x, z, size] of [[0, 0, 0.55], [0.42, 0.12, 0.4], [-0.32, 0.3, 0.42], [-0.12, -0.38, 0.36]] as const) {
    shape.leaves(at(x, size * 0.65, z), at(size, size * 0.85, size), at(0, 0.1, 0), isDetailed ? 40 : 14, isDetailed ? 0.2 : 0.3, new Color(0x34552a), new Color(0x8cab56), random);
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

const PETALS: Record<FlowerKind, [petal: number, heart: number]> = {
  daisy: [0xf6f4ea, 0xf0b92c], buttercup: [0xf7d02c, 0xd99a10], poppy: [0xd8392b, 0x2a1a1a], bellflower: [0x7d6cc9, 0xd9d2f2],
};

export function flowerShape(kind: FlowerKind): BufferGeometry {
  const random = randomNumbers(8);
  const shape = new Shape();
  const up = at(0, 1, 0);
  const [petal, heart] = PETALS[kind].map((color) => new Color(color)) as [Color, Color];
  for (let i = 0; i < 3; i++) {
    const [x, z] = [(random() - 0.5) * 0.9, (random() - 0.5) * 0.9];
    const head = at(x * 1.2, 0.7 + 0.4 * random(), z * 1.2);
    const stem = new Color(0x567a34);
    for (const place of [at(x - 0.02, 0, z), at(x + 0.02, 0, z), head]) shape.corner(place, up, stem);
    const tilt = at((random() - 0.5) * 0.6, 1, (random() - 0.5) * 0.6).normalize();
    const side = at(1, 0, 0).addScaledVector(tilt, -tilt.x).normalize();
    const other = tilt.clone().cross(side);
    const disc = (radius: number, lift: number, color: Color, corners: number) => {
      const edge = (n: number) => head.clone().addScaledVector(tilt, lift + radius * 0.25)
        .addScaledVector(side, Math.cos((n / corners) * 2 * Math.PI) * radius).addScaledVector(other, Math.sin((n / corners) * 2 * Math.PI) * radius);
      for (let n = 0; n < corners; n++) for (const place of [head.clone().addScaledVector(tilt, lift), edge(n + 1), edge(n)]) shape.corner(place, up, color);
    };
    disc(0.15, 0, petal, 7);
    disc(0.055, 0.03, heart, 5);
  }
  return shape.build();
}
