// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three";
import type { FlowerKind, TreeKind } from "../world/generate.ts";
import { randomNumbers } from "./shading.ts";

// Every plant is one shape with its colours in it. It stands at zero and, unless noted, is 1 high.

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Collects triangles. Each corner has its own direction for the light, so that leaves look soft. */
class Shape {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];

  corner(place: Vector3, normal: Vector3, color: Color): void {
    this.positions.push(place.x, place.y, place.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.colors.push(color.r, color.g, color.b);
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

  /** A bumpy ball of leaves: dark below, light above. With `leaves`, loose leaves stick out of it. */
  leaves(middle: Vector3, radius: Vector3, detail: number, leaves: number, leafSize: number, dark: Color, light: Color, random: () => number): void {
    const phase = random() * 9;
    const bump = (d: Vector3) => 1 + 0.12 * Math.sin(d.x * 5 + phase) * Math.sin(d.y * 6 + phase * 2) + 0.09 * Math.sin(d.z * 8 + phase * 3);
    const tint = (d: Vector3, more = 0) => dark.clone().lerp(light, Math.min(1, Math.max(0, 0.42 + 0.5 * d.y + more)));
    const ball = new IcosahedronGeometry(1, detail).getAttribute("position");
    const direction = new Vector3();
    for (let i = 0; i < ball.count; i++) {
      direction.fromBufferAttribute(ball, i).normalize();
      this.corner(direction.clone().multiply(radius).multiplyScalar(bump(direction) * (leaves > 0 ? 0.92 : 1)).add(middle), direction, tint(direction));
    }
    for (let i = 0; i < leaves; i++) {
      const up = random() * 1.8 - 0.8;
      const around = random() * 2 * Math.PI;
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      const out = at(flat * Math.cos(around), up, flat * Math.sin(around));
      const place = out.clone().multiply(radius).multiplyScalar(bump(out) * (0.93 + 0.14 * random())).add(middle);
      const [a, b] = [randomDirection(random), randomDirection(random)];
      const color = tint(out, (random() - 0.4) * 0.5);
      const size = leafSize * (0.6 + 0.8 * random());
      const tips = [a.clone().multiplyScalar(size), b.clone().multiplyScalar(size * 0.6), a.clone().multiplyScalar(-size), b.clone().multiplyScalar(-size * 0.6)];
      for (const c of [0, 1, 2, 0, 2, 3]) this.corner(place.clone().add(tips[c]!), out, color);
    }
  }

  /** One layer of hanging branches around a spruce. */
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
    return geometry;
  }
}

function randomDirection(random: () => number): Vector3 {
  return at(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
}

/** A tree of one kind. `detail` is 2 from close by, 1 for further away and 0 for the horizon. */
export function treeShape(kind: TreeKind, detail: 0 | 1 | 2, seed: number): BufferGeometry {
  const random = randomNumbers(seed);
  const shape = new Shape();
  const leaves = detail === 2 ? 1 : 0;
  if (kind === "spruce") {
    const [dark, light] = [new Color(0x1a3a22), new Color(0x4c7a40)];
    shape.stick(at(0, -0.03, 0), at(0, 0.9, 0), 0.022, 0.004, new Color(0x5a4232));
    const layers = [4, 7, 13][detail]!;
    for (let i = 0; i < layers; i++) {
      const up = i / layers;
      const bottom = 0.09 + 0.86 * up;
      shape.skirt(Math.min(1, bottom + 0.62 / layers + 0.12 * (1 - up) + 0.03), bottom, 0.2 * (1 - up) ** 0.85 + 0.012, [4, 6, 11][detail]!, dark, light, random);
    }
  } else if (kind === "pine") {
    const [dark, light] = [new Color(0x27472b), new Color(0x66894a)];
    shape.stick(at(0, -0.03, 0), at(0.02, 0.5, 0.01), 0.026, 0.018, new Color(0x5e463a), new Color(0xa0643f));
    shape.stick(at(0.02, 0.5, 0.01), at(0, 0.9, 0), 0.018, 0.006, new Color(0xa0643f));
    for (let i = 0; i < 8; i++) {
      const up = 0.52 + 0.4 * (i / 7);
      const angle = i * 2.4 + random();
      const reach = 0.15 * (1 - ((i / 7) ** 2) * 0.85);
      const end = at(Math.cos(angle) * reach, up + 0.03, Math.sin(angle) * reach);
      if (detail > 0) shape.stick(at(0.01, up - 0.03, 0), end, 0.007, 0.003, new Color(0x8a5a3c));
      shape.leaves(end, at(0.115, 0.055, 0.115).multiplyScalar(0.8 + 0.4 * random()), detail, leaves * 70, 0.022, dark, light, random);
    }
  } else {
    const isOak = kind === "oak";
    const [dark, light] = isOak ? [new Color(0x2c4a1e), new Color(0x7d9f45)] : [new Color(0x47692b), new Color(0xa3bd5a)];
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
      shape.leaves(middle, at(size, size * (isOak ? 0.82 : 1.15), size), detail, leaves * (isOak ? 130 : 90), isOak ? 0.026 : 0.021, dark, light, random);
    }
  }
  return shape.build();
}

export function bushShape(isDetailed: boolean, seed: number): BufferGeometry {
  const random = randomNumbers(seed);
  const shape = new Shape();
  for (const [x, z, size] of [[0, 0, 0.55], [0.42, 0.12, 0.4], [-0.32, 0.3, 0.42], [-0.12, -0.38, 0.36]] as const) {
    shape.leaves(at(x, size * 0.65, z), at(size, size * 0.85, size), isDetailed ? 2 : 1, isDetailed ? 90 : 0, 0.075, new Color(0x2a4520), new Color(0x7a9848), random);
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

/** Bent blades of grass. Their colour only says how light they are, because each tuft gets the colour of the ground. */
export function tuftShape(): BufferGeometry {
  const random = randomNumbers(3);
  const shape = new Shape();
  const up = at(0, 1, 0);
  const [low, high, tip] = [new Color(0.72, 0.72, 0.72), new Color(1.12, 1.12, 1.05), new Color(1.5, 1.45, 1.25)];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * 2 * Math.PI + random();
    const out = at(Math.cos(angle), 0, Math.sin(angle));
    const wide = at(-out.z, 0, out.x).multiplyScalar(0.05 + 0.03 * random());
    const foot = out.clone().multiplyScalar(0.05 + 0.4 * random());
    const height = 0.6 + 0.5 * random();
    const middle = foot.clone().addScaledVector(out, 0.1).addScaledVector(up, height * 0.6);
    const end = foot.clone().addScaledVector(out, 0.2 + 0.3 * random()).addScaledVector(up, height);
    const corners = [foot.clone().sub(wide), foot.clone().add(wide), middle.clone().addScaledVector(wide, -0.7), middle.clone().addScaledVector(wide, 0.7), end];
    const colors = [low, low, high, high, tip];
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
