// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  FrontSide, MeshLambertMaterial, Object3D, PlaneGeometry, TubeGeometry, Vector3, type Side,
} from "three";
import { HOUSE_SIZES, type Post, type Roadside, type Sign } from "../world/roadside.ts";
import { picture, write } from "./picture.ts";
import { extend, randomNumbers, SPOTS } from "./shading.ts";
import { treatModel } from "./treats.ts";
import { villageShape } from "./village.ts";

// In Three.js, x is east, y is up and z is south. Models look along x, so their right side is z.

const TEAL = "#127a7d";
const YELLOW = "#f2b632";
const DARK = "#1c2733";

/** Draws everything people have built beside the road. */
export class RoadsideModels {
  private walls = builtMaterial();
  private wood = new MeshLambertMaterial();
  private roadWidthM: number;
  private routeName: string;

  private country: string | undefined;

  constructor(roadWidthM: number, routeName: string, country: string | undefined) {
    this.country = country;
    this.roadWidthM = roadWidthM;
    this.routeName = routeName;
  }

  /** `index` is that of the stretch, and decides what its houses look like. */
  addTo(group: Group, { arches, signs, fences, houses, buildings, treats }: Roadside, index: number): void {
    const add = (model: Object3D, { east, north, height }: Post, turn: number) => {
      model.position.set(east, height, -north);
      model.rotation.y = turn;
      model.traverse((part) => (part.castShadow = part.receiveShadow = true));
      group.add(model);
    };
    for (const arch of arches) add(archModel(this.roadWidthM, arch.text, this.routeName), arch, arch.turn);
    for (const place of signs) add(signModel(place.sign), place, place.turn);
    houses.forEach((house, i) => add(new Mesh(houseShape(house.kind, house.height - house.lowestM + 0.5, Math.floor(index / 4) + i), this.walls), house, house.turn));
    if (buildings.length > 0) add(new Mesh(villageShape(buildings, this.country), this.walls), { east: 0, north: 0, height: 0 }, 0);
    for (const treat of treats) add(treatModel(treat.kind, treat.sizeM), treat, treat.turn);
    for (const posts of fences) add(fenceModel(posts, this.wood), posts[0]!, 0);
  }
}

/** An inflated arch with a banner, and a chequered line on the road below it. */
function archModel(roadWidthM: number, title: string, routeName: string): Group {
  const group = new Group();
  const [reach, top] = [roadWidthM / 2 + 1.5, 5.7];
  const rounded = (value: number) => Math.sign(value) * Math.abs(value) ** 0.4;
  const path = new CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => {
    const angle = (i / 40) * Math.PI;
    return new Vector3(0, top * rounded(Math.sin(angle)) - 0.4, reach * rounded(Math.cos(angle)));
  }), false, "centripetal");
  const tube = new TubeGeometry(path, 120, 0.48, 18);
  // Yellow bands on both legs.
  const places = tube.getAttribute("position");
  const [teal, yellow] = [new Color(TEAL), new Color(YELLOW)];
  const colors = Array.from({ length: places.count }, (_, i) => (Math.abs(places.getY(i) - 1.9) < 0.35 ? yellow : teal).toArray());
  tube.setAttribute("color", new Float32BufferAttribute(colors.flat(), 3));
  group.add(new Mesh(tube, new MeshLambertMaterial({ vertexColors: true })));

  const text = picture(1536, 256, (pen) => {
    pen.fillStyle = DARK;
    pen.fillRect(0, 0, 1536, 256);
    for (const x of [0, 1408]) checks(pen, x, 0, 32, 4, 8);
    write(pen, title, 768, 104, 132, "#ffffff");
    write(pen, routeName, 768, 208, 62, YELLOW, 1180);
  });
  const plain = new MeshLambertMaterial({ color: DARK });
  const banner = new Mesh(new BoxGeometry(1.06, 1.25, 7.5), [text, text, plain, plain, plain, plain]);
  banner.position.y = top - 0.4;
  const line = new Mesh(new PlaneGeometry(roadWidthM - 0.8, 0.8).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), picture(1024, 128, (pen) => checks(pen, 0, 0, 64, 16, 2)));
  line.position.y = 0.045;
  group.add(banner, line);
  return group;
}

function checks(pen: CanvasRenderingContext2D, left: number, top: number, size: number, columns: number, rows: number): void {
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      pen.fillStyle = (row + column) % 2 ? "#f4f4f0" : "#16181b";
      pen.fillRect(left + column * size, top + row * size, size, size);
    }
  }
}

function signModel(sign: Sign): Group {
  const [width, height] = { distance: [1.1, 0.75], climb: [1.9, 1.25], top: [1.5, 1], descent: [1.5, 1], bend: [0.9, 0.9] }[sign.kind] as [number, number];
  const [w, h] = [width * 256, height * 256];
  const front = picture(w, h, (pen) => {
    const [paper, ink] = { distance: ["#1f5f99", "#ffffff"], climb: [YELLOW, DARK], top: [TEAL, "#ffffff"], descent: [YELLOW, DARK], bend: ["#f4f4f0", "#c22f2a"] }[sign.kind] as [string, string];
    pen.fillStyle = ink;
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = paper;
    pen.fillRect(9, 9, w - 18, h - 18);
    /** A filled form through corners, given as parts of the board's width and height. */
    const form = (corners: [number, number][]) => {
      pen.fillStyle = ink;
      pen.beginPath();
      for (const [x, y] of corners) pen.lineTo(x * w, y * h);
      pen.fill();
    };
    if (sign.kind === "distance") write(pen, `${sign.km} km`, w / 2, h * 0.53, 104, ink);
    else if (sign.kind === "climb") {
      form([[0.1, 0.46], [0.9, 0.46], [0.9, 0.12]]);
      write(pen, `${(sign.lengthM / 1000).toFixed(1)} km`, w / 2, h * 0.61, 84, ink);
      write(pen, `${sign.percent.toFixed(0)} % average`, w / 2, h * 0.84, 56, ink);
    } else if (sign.kind === "top") {
      write(pen, "TOP", w / 2, h * 0.34, 104, ink);
      write(pen, `${sign.heightM.toFixed(0)} m`, w / 2, h * 0.73, 72, ink);
    } else if (sign.kind === "descent") {
      form([[0.12, 0.12], [0.12, 0.5], [0.88, 0.5]]);
      write(pen, `${sign.percent.toFixed(0)} %`, w / 2, h * 0.74, 96, ink);
    } else {
      const way = (x: number) => (sign.isLeft ? 1 - x : x);
      form([[way(0.22), 0.12], [way(0.48), 0.12], [way(0.82), 0.5], [way(0.48), 0.88], [way(0.22), 0.88], [way(0.54), 0.5]]);
    }
  });
  const group = new Group();
  const metal = new MeshLambertMaterial({ color: 0x9aa1a6 });
  const middle = sign.kind === "bend" ? 1.35 : 1.6 + height / 2;
  const board = new Mesh(new BoxGeometry(0.04, height, width), [metal, front, metal, metal, metal, metal]);
  board.position.y = middle;
  group.add(board);
  for (const side of width > 1.2 ? [-1, 1] : [0]) {
    const pole = new Mesh(new CylinderGeometry(0.035, 0.035, middle + height / 2 + 0.3, 8), metal);
    pole.position.set(0.06, (middle + height / 2 - 0.3) / 2, side * width * 0.35);
    group.add(pole);
  }
  return group;
}

/** Posts with two rails between them. The first post is at 0. */
function fenceModel(posts: Post[], wood: MeshLambertMaterial): InstancedMesh {
  const random = randomNumbers(Math.round(posts[0]!.east * 10) >>> 0);
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), wood, posts.length * 3 - 2);
  const [part, color] = [new Object3D(), new Color()];
  let count = 0;
  const put = () => {
    part.updateMatrix();
    mesh.setMatrixAt(count, part.matrix);
    mesh.setColorAt(count++, color.set(0x9c8464).multiplyScalar(0.8 + 0.35 * random()));
  };
  const first = posts[0]!;
  const placeOf = ({ east, north, height }: Post) => new Vector3(east - first.east, height - first.height, first.north - north);
  posts.forEach((post, i) => {
    const { east, north } = post;
    const place = placeOf(post);
    const next = posts[i + 1];
    part.position.copy(place).setY(place.y + 0.45);
    part.rotation.set((random() - 0.5) * 0.08, next ? Math.atan2(next.north - north, next.east - east) : part.rotation.y, (random() - 0.5) * 0.08);
    part.scale.set(0.13, 1.5, 0.13);
    put();
    if (!next) return;
    const nextPlace = placeOf(next);
    for (const up of [0.55, 0.98]) {
      const [from, to] = [place, nextPlace].map((p) => p.clone().setY(p.y + up + (random() - 0.5) * 0.06)) as [Vector3, Vector3];
      part.position.copy(from).add(to).multiplyScalar(0.5);
      part.scale.set(0.045, 0.13, from.distanceTo(to) + 0.12);
      part.lookAt(to);
      put();
    }
  });
  return mesh;
}

// What a surface is made of. The material below draws it.
export const [PLAIN, TILES, PLANKS, PLASTER, STONES, WINDOWS] = [0, 1, 2, 3, 4, 5];
export const FLOOR_M = 2.8;

/** For things with stones, planks or tiles, given by `surface`: metres across and up, and what it is made of. */
export function builtMaterial(side: Side = FrontSide): MeshLambertMaterial {
  return extend(new MeshLambertMaterial({ vertexColors: true, side }), {}, {
    common: "attribute vec3 surface;\nvarying vec3 vSurface;",
    begin_vertex: "vSurface = surface;",
  }, {
    common: `${SPOTS}\nvarying vec3 vSurface;`,
    // Lines fade where they would be thinner than a pixel, or they would shimmer.
    color_fragment: `
      vec2 on = vSurface.xy;
      float sharp = clamp(1.3 - 5.0 * max(fwidth(on.x), fwidth(on.y)), 0.0, 1.0);
      float made = vSurface.z;
      if (made > 4.5) {
        // Plaster with a window in each column on each floor, and here and there a door. Its foot is stone.
        float floorAt = floor(on.y / ${FLOOR_M.toFixed(1)});
        vec2 cell = vec2(floor(on.x), floorAt);
        vec2 p = vec2(fract(on.x) - 0.5, on.y - floorAt * ${FLOOR_M.toFixed(1)});
        float some = chance(cell);
        float look = clamp(1.5 - 1.4 * fwidth(on.y), 0.0, 1.0);
        diffuseColor.rgb *= 0.97 + 0.05 * spots(on * vec2(3.0, 1.1));
        bool isDoor = floorAt < 0.5 && some < 0.16;
        float bottom = isDoor ? 0.0 : 0.85;
        if (on.y > 0.0 && p.y > bottom && p.y < 2.15 && (isDoor || some > 0.24)) {
          float side = abs(p.x);
          vec3 paint = mix(vec3(0.03, 0.14, 0.1), vec3(0.2, 0.05, 0.03), step(0.5, chance(vec2(floor(on.x / 20.0), 7.0))));
          vec3 glass = vec3(0.035, 0.06, 0.09);
          vec3 part = diffuseColor.rgb;
          if (side < 0.15) part = isDoor ? paint : side < 0.012 || p.y < bottom + 0.07 || side > 0.132 ? vec3(0.85) : glass;
          else if (side < 0.27 && !isDoor) part = paint * 1.6;
          diffuseColor.rgb = mix(diffuseColor.rgb, part, look);
        }
        if (on.y < 0.0) diffuseColor.rgb = vec3(0.3, 0.28, 0.25) * (0.9 + 0.2 * spots(on * vec2(6.0, 3.0)));
      } else if (made > 3.5) {
        vec2 cell = vec2(on.x / 0.55 + 0.5 * mod(floor(on.y / 0.28), 2.0), on.y / 0.28);
        vec2 edge = min(fract(cell), 1.0 - fract(cell));
        diffuseColor.rgb *= 1.0 + sharp * (0.3 * (chance(floor(cell)) - 0.5) - 0.3 * (1.0 - smoothstep(0.03, 0.12, min(edge.x * 2.0, edge.y))));
      } else if (made > 2.5) {
        diffuseColor.rgb *= 0.97 + 0.05 * spots(on * 1.1) + 0.03 * sharp * spots(on * 9.0);
        diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.0, 0.9, on.y); // splashes from the ground
      } else if (made > 1.5) {
        float plank = on.x / 0.22;
        diffuseColor.rgb *= 1.0 + sharp * (0.24 * (chance(vec2(floor(plank), 3.0)) - 0.5) - 0.4 * (1.0 - smoothstep(0.0, 0.1, fract(plank))));
      } else if (made > 0.5) {
        vec2 tile = vec2(on.x / 0.3 + 0.5 * mod(floor(on.y / 0.34), 2.0), on.y / 0.34);
        diffuseColor.rgb *= 1.0 + 0.08 * spots(on * 0.8) + sharp * (0.26 * (chance(floor(tile)) - 0.5) - 0.38 * (1.0 - smoothstep(0.0, 0.22, fract(tile.y))) - 0.15 * (1.0 - smoothstep(0.0, 0.12, fract(tile.x))));
      }`,
  });
}

/** Collects flat surfaces. */
export class Faces {
  private positions: number[] = [];
  private colors: number[] = [];
  private surfaces: number[] = [];
  /** Added to all places. */
  origin = new Vector3();

  /**
   * A flat surface, with its corners against the clock as seen from outside. The first two are its bottom edge.
   * With `columns`, it is counted in columns of windows across, instead of metres.
   */
  face(corners: Vector3[], color: Color, made = PLAIN, columns?: { count: number; first: number }): void {
    const [a, b] = corners as [Vector3, Vector3];
    const across = b.clone().sub(a).normalize();
    const [scale, first] = columns ? [columns.count / b.distanceTo(a), columns.first] : [1, 20];
    const up = across.clone().cross(corners[2]!.clone().sub(a)).normalize().cross(across);
    for (let i = 2; i < corners.length; i++) {
      for (const corner of [a, corners[i - 1]!, corners[i]!]) {
        const from = corner.clone().sub(a);
        this.positions.push(corner.x + this.origin.x, corner.y + this.origin.y, corner.z + this.origin.z);
        this.colors.push(...color.toArray());
        this.surfaces.push(from.dot(across) * scale + first, from.dot(up) + a.y, made);
      }
    }
  }

  /** A box, given by the middle of its bottom. */
  box(x: number, y: number, z: number, long: number, high: number, deep: number, color: Color, made = PLAIN): void {
    const at = (a: number, b: number, c: number) => new Vector3(x + (a * long) / 2, y + b * high, z + (c * deep) / 2);
    for (const [a, c] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      // Left and right as seen from outside.
      const corner = (side: number, b: number) => at(a + side * c, b, c - side * a);
      this.face([corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)], color, made);
    }
    this.face([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], color, made);
    this.face([at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1)], color, made);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("surface", new Float32BufferAttribute(this.surfaces, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** A house or barn. The front, with the door, looks along z. `footM` is how far its stone foot goes down. */
function houseShape(kind: "house" | "barn", footM: number, form: number): BufferGeometry {
  const isHouse = kind === "house";
  const { long, deep } = HOUSE_SIZES[kind];
  const [wallM, roofM] = isHouse ? [form % 3 === 1 ? 3.1 : 5.2, 3] : [4.2, 3.4];
  const pick = (colors: number[]) => new Color(colors[form % colors.length]!);
  const wall = isHouse ? pick([0xeee6d3, 0xe3c9a0, 0xf2efe8, 0xd9b8a0]) : pick([0x8a4a36, 0x7d6549]);
  const roof = pick([0xa4543a, 0x5d646c, 0x8f4836]);
  const [white, glass, stone] = [new Color(0xf3f1ea), new Color(0x33475a), new Color(0x9b948a)];
  const paint = pick([0x2f6b5e, 0x35577d, 0x8a3b32]);
  const made = isHouse ? PLASTER : PLANKS;
  const building = new Faces();
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

  building.box(0, -footM, 0, long + 0.2, footM + 0.45, deep + 0.2, stone, STONES);
  building.box(0, 0, 0, long, wallM, deep, wall, made);
  const [halfLong, halfDeep] = [long / 2, deep / 2];
  building.face([at(halfLong, wallM, halfDeep), at(halfLong, wallM, -halfDeep), at(halfLong, wallM + roofM, 0)], wall, made);
  building.face([at(-halfLong, wallM, -halfDeep), at(-halfLong, wallM, halfDeep), at(-halfLong, wallM + roofM, 0)], wall, made);

  // The roof reaches past the walls, and has a thickness.
  const [end, over, thick] = [halfLong + 0.45, 0.55, 0.2];
  const eaveY = wallM - (over / halfDeep) * roofM;
  for (const side of [1, -1]) {
    const eave = (x: number, up: number) => at(x * side, eaveY + up, (halfDeep + over) * side);
    const ridge = (x: number, up: number) => at(x * side, wallM + roofM + up, 0);
    building.face([eave(-end, thick), eave(end, thick), ridge(end, thick), ridge(-end, thick)], roof, TILES);
    building.face([eave(end, 0), eave(-end, 0), ridge(-end, 0), ridge(end, 0)], white);
    building.face([eave(-end, 0), eave(end, 0), eave(end, thick), eave(-end, thick)], white);
    building.face([eave(end, 0), ridge(end, 0), ridge(end, thick), eave(end, thick)], white);
    building.face([ridge(-end, 0), eave(-end, 0), eave(-end, thick), ridge(-end, thick)], white);
  }

  if (!isHouse) {
    // A wide double door, with white boards around and across it.
    building.box(0, 0.1, halfDeep, 4, 3.3, 0.12, wall.clone().multiplyScalar(0.75), PLANKS);
    for (const x of [-2, 0, 2]) building.box(x, 0.1, halfDeep, 0.16, 3.4, 0.2, white);
    for (const y of [0.15, 1.7, 3.35]) building.box(0, y, halfDeep, 4.1, 0.16, 0.18, white);
    for (const side of [-1, 1]) building.box(side * halfLong, wallM - 0.2, 0, 0.14, 1.3, 1.3, white);
    return building.build();
  }

  const front = (x: number, y: number, side: number) => {
    const z = halfDeep * side;
    building.box(x, y, z, 1.25, 1.5, 0.12, white);
    for (const half of [-1, 1]) building.box(x + half * 0.28, y + 0.1, z, 0.48, 1.3, 0.16, glass);
    building.box(x, y - 0.1, z, 1.45, 0.1, 0.34, white);
    for (const half of [-1, 1]) building.box(x + half * 0.93, y, z, 0.5, 1.5, 0.14, paint, PLANKS);
  };
  const floors = wallM > 4 ? [0.95, 3.25] : [0.95];
  floors.forEach((y, floor) => {
    for (const x of [-3.7, 0, 3.7]) {
      if (floor > 0 || x !== 0) front(x, y, 1);
      front(x, y, -1);
    }
    for (const side of [-1, 1]) {
      const x = halfLong * side;
      building.box(x, y, 0, 0.12, 1.5, 1.25, white);
      for (const half of [-1, 1]) building.box(x, y + 0.1, half * 0.28, 0.16, 1.3, 0.48, glass);
      building.box(x, y - 0.1, 0, 0.34, 0.1, 1.45, white);
    }
  });
  building.box(0, 0, halfDeep, 1.4, 2.45, 0.14, white);
  building.box(0, 0.05, halfDeep, 1.05, 2.2, 0.2, paint, PLANKS);
  building.box(0, -footM, halfDeep + 0.7, 2, footM + 0.05, 1.4, stone, STONES); // the step
  building.box(long * 0.28, wallM + roofM - 1.6, -0.9, 0.8, 2.6, 0.8, new Color(0x94604a), STONES);
  building.box(long * 0.28, wallM + roofM + 1, -0.9, 0.95, 0.14, 0.95, stone);
  return building.build();
}
