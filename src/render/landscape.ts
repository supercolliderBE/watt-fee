// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshLambertMaterial, Object3D,
  type IUniform, type Material, type Texture, type Vector3,
} from "three";
import { GRASS_FIELDS, type Place, type World } from "../world/generate.ts";
import { bushShape, flowerShape, rockShape, treeShape, tuftShape, twigTexture } from "./plants.ts";
import { extend, SPOTS } from "./shading.ts";

// In Three.js, x is east, y is up and z is south.

const NEAR_M = 130; // trees closer than this have all their twigs
const MIDDLE_M = 400; // and further away than this, they are very simple
const BLOCK_M = 140;
const SHADOW_M = 280; // nothing further away can cast a shadow that is drawn
const GRASS_M = 75;
const FAR_M = 1100;

/** The colour of meadow at a place. Land and grass both use it, so that grass has the colour of the ground below it. */
const MEADOW = /* glsl */ `
${SPOTS}
varying vec2 vPlace;

vec3 meadow(vec3 base, vec2 p) {
  base *= 1.0 + 0.15 * spots(p / 47.0) + 0.12 * spots(p / 13.0 + 30.0) + 0.09 * spots(p / 3.1 + 60.0);
  base = mix(base, base * vec3(1.4, 1.14, 0.8), 0.6 * smoothstep(0.0, 0.8, spots(p / 33.0 + 90.0)));
  return mix(base, base * vec3(0.68, 0.9, 0.7), 0.6 * smoothstep(0.1, 0.8, spots(p / 19.0 + 140.0)));
}
`;

/** Leaves and blades are thin: both sides get the light that their plant gets there. */
const SOFT_LIGHT = "normal = normalize(vNormal);\nnonPerturbedNormal = normal;";

/** Land and everything that grows or lies on it. */
export class Landscape {
  readonly group = new Group();
  private parts: { mesh: InstancedMesh; east: number; north: number; fromM: number; toM: number }[] = [];
  private time: IUniform<number> = { value: 0 };

  constructor(world: World, grain: Texture) {
    const land = landMesh(world.land, grain);
    this.group.add(land.mesh);

    // Shadows come from the simplest form of a tree. Leaves get no shadows themselves: that would be slow, and
    // too dark. Their light depends on where in the crown they are.
    const unseen = new MeshLambertMaterial({ colorWrite: false, depthWrite: false });
    const leaves = extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, map: twigTexture(), alphaTest: 0.4, alphaToCoverage: true }), {}, {}, { normal_fragment_begin: SOFT_LIGHT });
    for (const kind of ["spruce", "pine", "oak", "birch"] as const) {
      const all = world.trees.filter((tree) => tree.kind === kind);
      // Two forms of each kind, so that neighbours differ.
      for (const form of [0, 1]) {
        const trees = all.filter((_, i) => i % 2 === form);
        this.scatter(trees, BLOCK_M, treeShape(kind, 2, 11 + form), leaves, 0, NEAR_M, varied, "none");
        this.scatter(trees, BLOCK_M, treeShape(kind, 1, 11 + form), leaves, NEAR_M, MIDDLE_M, varied, "none");
      }
      this.scatter(all, BLOCK_M, treeShape(kind, 0, 11), leaves, MIDDLE_M, FAR_M, varied, "none");
      this.scatter(all, BLOCK_M, treeShape(kind, 0, 11), unseen, 0, SHADOW_M, undefined, "casts");
    }
    this.scatter(world.bushes, BLOCK_M, bushShape(true, 21), leaves, 0, NEAR_M, varied, "none");
    this.scatter(world.bushes, BLOCK_M, bushShape(false, 21), unseen, 0, NEAR_M, undefined, "casts");
    this.scatter(world.bushes, BLOCK_M, bushShape(false, 21), leaves, NEAR_M, 500, varied, "none");
    const stone = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const form of [0, 1, 2]) this.scatter(world.rocks.filter((_, i) => i % 3 === form), BLOCK_M, rockShape(31 + form), stone, 0, 500, varied, "both");

    // Small plants grow out of the ground as the rider comes closer, and move in the wind.
    const small = {
      common: `${MEADOW}\nuniform float time;`,
      begin_vertex: `
        vec2 stands = instanceMatrix[3].xz;
        vPlace = vec2(stands.x, -stands.y);
        transformed *= 1.0 - smoothstep(0.55, 1.0, distance(cameraPosition.xz, stands) / ${GRASS_M.toFixed(1)});
        transformed.x += 0.16 * position.y * position.y * sin(time * 1.7 + stands.x * 0.35 + stands.y * 0.2);`,
    };
    const blades = extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), { time: this.time }, small,
      { common: MEADOW, color_fragment: "diffuseColor.rgb = meadow(diffuseColor.rgb, vPlace);", normal_fragment_begin: SOFT_LIGHT });
    const petals = extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), { time: this.time }, small, { normal_fragment_begin: SOFT_LIGHT });
    const tufts: Place[] = [];
    for (let i = 0; i < world.grass.length; i += GRASS_FIELDS) {
      const [east, north, height, sizeM, turn] = world.grass.subarray(i, i + GRASS_FIELDS) as unknown as [number, number, number, number, number];
      tufts.push({ east, north, height, sizeM, turn });
    }
    this.scatter(tufts, 40, tuftShape(), blades, 0, GRASS_M, land.colorAt, "receives");
    for (const kind of ["daisy", "buttercup", "poppy", "bellflower"] as const) {
      this.scatter(world.flowers.filter((flower) => flower.kind === kind), 80, flowerShape(kind), petals, 0, GRASS_M, undefined, "receives");
    }
  }

  /** Shows only what is near enough to be seen. */
  update(camera: Vector3, elapsedS: number): void {
    this.time.value += elapsedS;
    for (const { mesh, east, north, fromM, toM } of this.parts) {
      const distanceM = Math.hypot(camera.x - east, -camera.z - north);
      mesh.visible = distanceM >= fromM && distanceM < toM;
    }
  }

  /** Puts a shape at many places, in square blocks that can be shown and hidden. */
  private scatter(
    places: Place[], blockM: number, shape: BufferGeometry, material: Material, fromM: number, toM: number,
    colorAt: ((place: Place, color: Color) => void) | undefined, shadows: "none" | "casts" | "receives" | "both",
  ): void {
    const blocks = new Map<string, Place[]>();
    for (const place of places) {
      const key = `${Math.floor(place.east / blockM)} ${Math.floor(place.north / blockM)}`;
      const block = blocks.get(key);
      if (block) block.push(place);
      else blocks.set(key, [place]);
    }
    const half = blockM / 2;
    const [object, color] = [new Object3D(), new Color()];
    for (const block of blocks.values()) {
      const mesh = new InstancedMesh(shape, material, block.length);
      block.forEach((place, i) => {
        object.position.set(place.east, place.height, -place.north);
        object.rotation.y = place.turn;
        object.scale.setScalar(place.sizeM);
        object.updateMatrix();
        mesh.setMatrixAt(i, object.matrix);
        if (colorAt) {
          colorAt(place, color);
          mesh.setColorAt(i, color);
        }
      });
      mesh.castShadow = shadows === "casts" || shadows === "both";
      mesh.receiveShadow = shadows === "receives" || shadows === "both";
      this.group.add(mesh);
      const [east, north] = [block[0]!.east, block[0]!.north].map((value) => Math.floor(value / blockM) * blockM + half) as [number, number];
      // Small plants shrink by distance themselves, so their block must stay until all of it is far away.
      this.parts.push({ mesh, east, north, fromM, toM: toM === GRASS_M ? toM + half * Math.SQRT2 : toM });
    }
  }
}

/** Every plant a little lighter, darker, yellower or greener than the next. */
function varied({ turn }: Place, color: Color): void {
  const [a, b] = [Math.sin(turn * 57), Math.sin(turn * 131)];
  color.setRGB(1 + 0.14 * a + 0.09 * b, 1 + 0.14 * a, 1 + 0.12 * a - 0.08 * b);
}

function landMesh({ east, north, cellM, columns, rows, heights }: World["land"], grain: Texture) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      positions.push(east + column * cellM, heights[row * columns + column]!, -(north + row * cellM));
      if (row === rows - 1 || column === columns - 1) continue;
      const corner = row * columns + column;
      // The same two triangles as in heightAt().
      indices.push(corner, corner + 1, corner + columns, corner + 1, corner + columns + 1, corner + columns);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Steep land is rock, high land is dry grass, and the rest is green.
  const [green, dry, rock] = [new Color(0x74984a), new Color(0xa89a58), new Color(0x8d8578)];
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const normals = geometry.getAttribute("normal");
  const colors = Array.from(heights, (height, i) => green.clone()
    .lerp(dry, Math.min(1, Math.max(0, (height - lowest - 25) / 90)))
    .lerp(rock, Math.min(1, Math.max(0, (0.93 - normals.getY(i)) / 0.08))));
  geometry.setAttribute("color", new Float32BufferAttribute(colors.flatMap((color) => color.toArray()), 3));

  const material = extend(new MeshLambertMaterial({ vertexColors: true }), { grain: { value: grain } }, {
    common: "varying vec2 vPlace;",
    begin_vertex: "vPlace = vec2(position.x, -position.z);",
  }, {
    common: `uniform sampler2D grain;\n${MEADOW}`,
    color_fragment: `
      diffuseColor.rgb = meadow(diffuseColor.rgb, vPlace);
      diffuseColor.rgb *= 1.0 + 1.1 * (texture2D(grain, vPlace / 9.0).r - 0.5) + 0.9 * (texture2D(grain, vPlace.yx / 31.0).r - 0.5) + 0.1 * spots(vPlace / 0.7);`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;

  /** The colour between the four corners around a place. */
  const colorAt = (place: Place, color: Color) => {
    const [x, y] = [(place.east - east) / cellM, (place.north - north) / cellM];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const corner = (c: number, r: number) => colors[(row + r) * columns + column + c]!;
    color.copy(corner(0, 0)).lerp(corner(1, 0), x - column);
    color.lerp(corner(0, 1).clone().lerp(corner(1, 1), x - column), y - row);
  };
  return { mesh, colorAt };
}
