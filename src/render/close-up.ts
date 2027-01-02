// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  type Color, DoubleSide, Float32BufferAttribute, InstancedMesh, LOD, MeshLambertMaterial, NoColorSpace, Object3D, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, Vector2,
  BufferGeometry, type IUniform, type Material, type Mesh,
} from "three";
import type { Post } from "../world/roadside.ts";
import type { Houses } from "../world/houses.ts";
import { loadHousePhotos, type HousePhotos } from "./house-photos.ts";
import { lampLit } from "./lamps.ts";
import { extend } from "./shading.ts";
import { weathered } from "./weathered.ts";

// Photographed surfaces and scanned stones and plants, for what is close to the rider. tools/close-up.py makes the files with Blender.

const FILES = {
  ground: new URL("./close-up/ground.webp", import.meta.url).href,
  limestone: new URL("./close-up/limestone.webp", import.meta.url).href,
  road: new URL("./close-up/road.webp", import.meta.url).href,
  loose: new URL("./close-up/loose.webp", import.meta.url).href,
  stone: new URL("./close-up/stone.webp", import.meta.url).href,
  stoneBends: new URL("./close-up/stone-bends.webp", import.meta.url).href,
  bark: new URL("./close-up/bark.webp", import.meta.url).href,
  /** The pictures of twigs in plants.ts: leaves and fir at the left and right, and for `pines` another left half. */
  pines: new URL("./close-up/pines.webp", import.meta.url).href,
  twigs: new URL("./close-up/twigs.webp", import.meta.url).href,
  grass: new URL("./close-up/grass.webp", import.meta.url).href,
};
const STONES = new URL("./close-up/stones.glb", import.meta.url).href;

export interface CloseUp {
  pictures: Record<keyof typeof FILES, Texture>;
  /** Boulders and pieces of wall, by name: `rock0_0`, where the last number is 0 for near and 1 for further away. */
  stones: Map<string, BufferGeometry>;
  houses: HousePhotos;
}
export const ROCK_FORMS = 6;
const WALL_FORMS = 2;
const [WALL_LONG_M, WALL_NEAR_M] = [3, 38];
const PIECES = 5; // of a wall, that change to a simpler shape together

export const PHOTO_SHARPNESS = 8; // when seen from low above the ground

/** Gets all files, with the photographs for this `kind` of houses. This takes a moment, so it is done before the ride. */
export async function loadCloseUp(anisotropy: number, kind: Houses): Promise<CloseUp> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const loader = new TextureLoader();
  const [pictures, { scene }, houses] = await Promise.all([
    Promise.all(Object.entries(FILES).map(async ([name, address]) => {
      const picture = await loader.loadAsync(address);
      picture.wrapS = picture.wrapT = RepeatWrapping;
      picture.anisotropy = anisotropy;
      picture.colorSpace = name === "stone" || name === "twigs" || name === "pines" || name === "grass" ? SRGBColorSpace : NoColorSpace;
      return [name, picture] as const;
    })),
    new GLTFLoader().loadAsync(STONES),
    loadHousePhotos(kind, anisotropy),
  ]);
  const stones = new Map<string, BufferGeometry>();
  scene.traverse((part) => {
    const { geometry } = part as Mesh;
    if (!geometry) return;
    // Crowds give each thing a colour, which is multiplied with this white.
    geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(geometry.getAttribute("position")!.count * 3).fill(1), 3));
    stones.set(part.name, geometry);
  });
  return { pictures: Object.fromEntries(pictures) as CloseUp["pictures"], stones, houses };
}

/** A photograph as something to multiply a colour with: 1 on average. Each comes in two sizes and directions, so that one does not see it repeat. Needs `spots`. */
export const PHOTO = /* glsl */ `
vec4 photo(sampler2D picture, vec2 p, float sizeM) {
  vec4 one = texture2D(picture, p / sizeM);
  vec4 two = texture2D(picture, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / (sizeM * 1.7) + 0.37);
  vec4 both = mix(one, two, smoothstep(-0.25, 0.25, spots(p / sizeM * 0.8 + 3.0)));
  return vec4(pow(both.rgb * 2.0, vec3(1.8)), both.a * 2.0 - 1.0);
}
`;

export const uniformsOf = ({ pictures }: CloseUp, ...names: (keyof typeof FILES)[]): Record<string, IUniform> =>
  Object.fromEntries(names.map((name) => [`${name}Photo`, { value: pictures[name] }]));

/** For the land where there is no limestone: grass, or loose stones where little is green. */
export const PHOTO_LAND = /* glsl */ `
      if (length(vAway) < 160.0 && vWater < 0.3) {
        float shownHere = (1.0 - smoothstep(50.0, 160.0, length(vAway))) * (1.0 - smoothstep(0.0, 0.3, abs(vWater)));
        // Not on snow, which is white and blue.
        shownHere *= 1.0 - smoothstep(0.5, 0.65, diffuseColor.b);
        float green = smoothstep(0.0, 0.18, (diffuseColor.g - 0.5 * (diffuseColor.r + diffuseColor.b)) / max(diffuseColor.g, 0.01));
        vec4 seen = mix(photo(loosePhoto, vPlace, 2.1), photo(groundPhoto, vPlace, 2.3), green);
        diffuseColor.rgb *= mix(vec3(1.0), seen.rgb, shownHere);
        landRelief += 0.02 * shownHere * seen.a;
      }`;

/** For boulders. */
export function boulderMaterial({ pictures }: CloseUp): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, map: pictures.stone, normalMap: pictures.stoneBends, normalScale: new Vector2(1.2, 1.2) });
  material.color.setRGB(1.4, 1.48, 1.55); // the scans are browner than limestone
  return lampLit(weathered(material));
}

/** For clumps of grass: the colour of the land below, with the light and dark of a photograph. */
export function clumpMaterial({ pictures }: CloseUp, uniforms: Record<string, IUniform>, vertex: Record<string, string>, fragment: Record<string, string>): MeshLambertMaterial {
  return lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, map: pictures.grass, alphaTest: 0.35, alphaToCoverage: true }), uniforms, vertex, {
    ...fragment,
    map_fragment: `
      // Thin blades would vanish where the picture is drawn small.
      vec2 texel = fwidth(vMapUv) * vec2(2048.0, 512.0);
      diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.8 * max(0.0, log2(max(texel.x, texel.y)))));
      diffuseColor.rgb *= vec3(3.4, 3.4, 3.2);`,
  }), "snowHere *= 0.8;"));
}

/** Pictures of clumps of grass that stand up, in all directions. As large as the usual patch of blades. */
export function clumpShape(isDetailed: boolean): BufferGeometry {
  const [places, normals, uvs, colors]: [number[], number[], number[], number[]] = [[], [], [], []];
  const count = isDetailed ? 20 : 9;
  for (let i = 0; i < count; i++) {
    const [around, away] = [i * 2.39996, 2.3 * Math.sqrt(i / count)];
    const turn = i * 1.9 + 0.4;
    const [x, z, ex, ez] = [away * Math.cos(around), away * Math.sin(around), Math.cos(turn), Math.sin(turn)];
    const [wide, high] = [1.05, 1.4 * (0.8 + 0.25 * Math.sin(i * 7))];
    const leans = 0.25 * Math.sin(i * 5);
    for (const [side, up] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) {
      places.push(x + side * wide * ex - up * leans * ez, up * high - 0.12, z + side * wide * ez + up * leans * ex);
      normals.push(0, 1, 0);
      uvs.push((i % 4) / 4 + (side + 1) / 8, up);
      const light = 0.86 + 0.4 * up;
      colors.push(light, light, light);
    }
  }
  const shape = new BufferGeometry();
  for (const [name, values, size] of [["position", places, 3], ["normal", normals, 3], ["uv", uvs, 2], ["color", colors, 3]] as const) shape.setAttribute(name, new Float32BufferAttribute(values, size));
  return shape;
}

/** Walls of loose limestone, stone by stone. */
export class StoneWalls {
  private closeUp: CloseUp;
  private material: Material;

  /** `color` is that of the stones of the region. */
  constructor(closeUp: CloseUp, color: Color) {
    this.closeUp = closeUp;
    const picture = closeUp.pictures.limestone.clone();
    picture.colorSpace = SRGBColorSpace;
    const material = new MeshLambertMaterial({ map: picture });
    material.color.copy(color).multiplyScalar(5.2); // the picture is that dark
    this.material = lampLit(weathered(material));
  }

  /** A wall through these posts. The first one is at 0. */
  model(posts: Post[]): Object3D {
    const first = posts[0]!;
    const all = new Object3D();
    const place = new Object3D();
    for (let from = 0; from < posts.length - 1; from += PIECES) {
      const part = posts.slice(from, from + PIECES + 1);
      const middle = part[Math.floor(part.length / 2)]!;
      const lod = new LOD();
      lod.position.set(middle.east - first.east, middle.height - first.height, first.north - middle.north);
      for (const [level, awayM] of [[0, 0], [1, WALL_NEAR_M]] as const) {
        const both = new Object3D();
        for (let form = 0; form < WALL_FORMS; form++) {
          const pieces = part.slice(1).flatMap((to, i) => ((from + i) % WALL_FORMS === form ? [[part[i]!, to] as const] : []));
          if (pieces.length === 0) continue;
          const mesh = new InstancedMesh(this.closeUp.stones.get(`wall${form}_${level}`)!, this.material, pieces.length);
          mesh.userData["isShared"] = true; // its shape and material are those of all walls
          pieces.forEach(([a, b], i) => {
            const [x, up, z] = [b.east - a.east, b.height - a.height, a.north - b.north];
            const long = Math.hypot(x, z);
            place.position.set(a.east - middle.east, a.height - middle.height, middle.north - a.north);
            place.rotation.set(0, Math.atan2(-z, x), Math.atan2(up, long), "YXZ");
            place.scale.set(Math.hypot(long, up) / WALL_LONG_M, 1, 1);
            place.updateMatrix();
            mesh.setMatrixAt(i, place.matrix);
          });
          both.add(mesh);
        }
        lod.addLevel(both, awayM);
      }
      all.add(lod);
    }
    return all;
  }
}

/** Bare limestone between the grass: blocks as large as a table, with deep cracks between them that the rain made. For the land; -vWater is how much of it there is. */
export const limestoneLand = (hasPhotos: boolean) => /* glsl */ `
      float bareHere = clamp(-vWater, 0.0, 1.0);
      float rockAway = length(vAway);
      ${hasPhotos ? `
      if (rockAway < 160.0) {
        vec4 seen = photo(groundPhoto, vPlace, 2.3);
        float shownHere = 1.0 - smoothstep(50.0, 160.0, rockAway);
        diffuseColor.rgb *= mix(vec3(1.0), seen.rgb, shownHere);
        landRelief += 0.02 * shownHere * seen.a;
      }` : ""}
      if (bareHere > 0.0) {
        float close = 1.0 - smoothstep(60.0, 220.0, rockAway);
        float ragged = bareHere + 0.22 * spots(vPlace / 11.0) + close * (0.2 * spots(vPlace / 2.9 + 7.0) + 0.1 * spots(vPlace / 0.8));
        float onRock = smoothstep(0.5 - 0.02 - 0.2 * (1.0 - close), 0.5 + 0.05 + 0.2 * (1.0 - close), ragged);
        // Long cracks that lie almost next to each other, and shorter ones across them. None is quite straight, and slabs differ in size.
        vec2 q = vec2(vPlace.x * 0.97 - vPlace.y * 0.24, vPlace.x * 0.24 + vPlace.y * 0.97);
        q += 1.1 * vec2(spots(vPlace / 6.1), spots(vPlace / 6.1 + 30.0)) + 0.3 * vec2(spots(vPlace / 1.7), spots(vPlace / 1.7 + 30.0)) + 0.09 * vec2(spots(vPlace * 2.1), spots(vPlace * 2.1 + 9.0));
        float column = floor(q.x / 1.3);
        float longM = 0.9 + 3.2 * chance(vec2(column, 4.0));
        float shift = chance(vec2(column, 8.0));
        float row = floor(q.y / longM + shift);
        // The crack on each side of a column has its own place.
        float left = 0.32 * (chance(vec2(column, 5.0)) - 0.5), right = 0.32 * (chance(vec2(column + 1.0, 5.0)) - 0.5);
        float x = fract(q.x / 1.3);
        float block = chance(vec2(column, row));
        float y = fract(q.y / longM + shift);
        float toCrack = min(min(abs(x - left), abs(1.0 + right - x)) * 1.3, min(y, 1.0 - y) * longM + 0.05 * step(0.6, block));
        float pixel = max(fwidth(vPlace.x), fwidth(vPlace.y));
        float wideM = 0.015 + 0.06 * smoothstep(-0.4, 0.8, spots(vPlace / 3.3 + 50.0));
        float crack = (1.0 - smoothstep(wideM, wideM + 0.05 + pixel, toCrack)) * (1.0 - smoothstep(0.05, 0.35, pixel));
        // Hollows where rain stands, with moss in them.
        float hollow = close * smoothstep(0.45, 0.8, spots(vPlace / 0.55 + 80.0) + 0.3 * spots(vPlace / 0.2));
        vec3 rockColor = vec3(0.4, 0.4, 0.385) * (0.86 + 0.28 * block) * (1.0 + 0.16 * spots(vPlace / 5.0) + 0.1 * spots(vPlace / 37.0));
        float rough = 0.5;
        ${hasPhotos ? `
        vec4 stone = photo(limestonePhoto, vPlace, 2.9);
        rockColor *= mix(vec3(1.0), stone.rgb, 0.85 * close);
        rough = stone.a;` : ""}
        // Grass and ferns grow in some of the cracks, and others are only deep and dark.
        vec3 inCrack = mix(vec3(0.035, 0.037, 0.03), diffuseColor.rgb * 0.75, step(0.4, chance(vec2(column, row + 21.0))));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(rockColor * (1.0 - 0.45 * hollow), inCrack, 0.92 * crack), onRock);
        landRelief = mix(landRelief, 0.06 * close * (1.0 - crack) + 0.05 * close * rough - 0.03 * hollow, onRock);
      }
`;
