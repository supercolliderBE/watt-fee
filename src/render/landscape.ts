// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BoxGeometry, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, Points,
  type Camera, type IUniform, type Object3D, type Texture, type Vector3,
} from "three";
import { GRASS_FIELDS, ROAD_WIDTH_M, type Place, type World } from "../world/generate.ts";
import { CELL_M, TILE_CELLS, TILE_M, TILE_ROW, type Land, type LandTile } from "../world/land.ts";
import { animalOf, treatsOf } from "../world/roadside.ts";
import { sightsOf } from "../world/sights.ts";
import { treesOf, type Climate, type TreeKind } from "../world/climate.ts";
import { surfaceAt } from "../core/route/surface.ts";
import { positivePart, without, type Flat } from "../world/shapes.ts";
import { Crowd, makeSpots, type Spots, type View } from "./crowd.ts";
import { lampLit } from "./lamps.ts";
import { DETAIL, type Detail } from "./detail.ts";
import { animalShape } from "./animals.ts";
import { BASALT, landColor, landKind } from "./land-color.ts";
import { agaveShape, bushShape, flowerShape, rockShape, treeShape, tuftShape, twigTexture } from "./plants.ts";
import { boulderMaterial, clumpMaterial, clumpShape, limestoneLand, PHOTO, PHOTO_LAND, ROCK_FORMS, uniformsOf, type CloseUp } from "./close-up.ts";
import { PAVING } from "./paving.ts";
import { roadMeshes, roadsideMaterial } from "./road-mesh.ts";
import { RoadPosts } from "./road-posts.ts";
import { roadStyleOf, type RoadStyle } from "./road-style.ts";
import { MOUTH_M, roundaboutMeshes } from "./roundabout.ts";
import { pitchMaterial, pitchMeshes } from "./pitches.ts";
import { RoadsideModels } from "./roadside.ts";
import { cropsOf } from "../world/fields.ts";
import { cropShape, LEAFY_CROPS } from "./crop-plants.ts";
import { rockTint, soilOf } from "./region-land.ts";
import { flowersOf, specialBushOf } from "./region-plants.ts";
import { StreetLamps } from "./street-lamps.ts";
import { extend, SPOTS } from "./shading.ts";
import { tarmacMaterial } from "./tarmac.ts";
import { vergeMaterial } from "./verge.ts";
import { riverMaterial } from "./river.ts";
import { holesFor, stoneworks, wayMaterial, wayMeshes, type Hole } from "./ways.ts";
import { bend, shiny } from "./shine.ts";
import { weathered } from "./weathered.ts";

// In Three.js, x is east, y is up and z is south.

const NEAR_M = 130; // trees closer than this have all their twigs
const MIDDLE_M = 400; // and further away than this, they are very simple
const ROUND_SHADOW_M = 60; // closer by, shadows of trees are as round as the trees
const BLADES_M = 20; // closer than this, patches of grass have all their blades
const [CROPS_NEAR_M, CROPS_M] = [30, 190];
const CASTS_M = 150; // things this far outside the place with shadows can still cast one into it
export const FAR_M = 1100; // nothing beside the road is drawn further away
const STRETCH_M = FAR_M + 100;
const PREPARE_M = FAR_M + 1050; // the shape of the land is needed this far, because trees and what they make room for stand far beside the road
const WORK_MS = 2; // spent on new things in one picture, and as much on choosing: more would be a hitch
const FORGET_M = 2800;
const CHOOSE_EVERY_M = 4;
const CHOOSE_TURN = 0.04; // radians

/** The colour of meadow at a place. Land and grass both use it, so that grass has the colour of the ground below it. */
/** Lava: a dark crust that breaks into plates, with what is hot between them. It drifts slowly. `heat` is that of a corner of the land. */
const LAVA = /* glsl */ `
vec3 lavaAt(vec2 p, float heat, float time, float away, out float crust) {
  float close = 1.0 - smoothstep(150.0, 700.0, away);
  float ragged = heat + close * (0.13 * spots(p / 9.0 + 5.0) + 0.06 * spots(p / 2.7));
  float inside = smoothstep(0.42, 0.62, ragged);
  vec2 q = p + 1.6 * vec2(spots(p / 6.0 + time * 0.03), spots(p / 6.0 + 40.0 - time * 0.03));
  // The cracks are where the variation goes through its middle.
  float wide = 1.0 - smoothstep(0.0, 0.34, abs(spots(q / 5.0 + time * 0.012)));
  float thin = 1.0 - smoothstep(0.0, 0.2, abs(spots(q / 1.9 + 70.0 - time * 0.02)));
  float cracks = max(wide, 0.75 * thin);
  float core = smoothstep(0.72, 1.0, ragged);
  float hot = inside * mix(0.66, clamp(cracks * 0.95 + core * (0.55 + 0.3 * spots(q / 3.0 - time * 0.05)), 0.0, 1.2), close);
  hot *= 1.0 + 0.12 * sin(time * 1.3 + p.x * 0.11 + p.y * 0.07);
  crust = inside * close * (1.0 - hot);
  vec3 color = vec3(0.75, 0.075, 0.002) * smoothstep(0.03, 0.4, hot) + vec3(1.1, 0.85, 0.03) * smoothstep(0.35, 1.0, hot);
  // It shines on the ground beside it.
  return color + vec3(0.1, 0.02, 0.001) * smoothstep(0.05, 0.45, heat) * (1.0 - inside);
}
`;
const MEADOW = /* glsl */ `
${SPOTS}
varying vec2 vPlace;

vec3 meadow(vec3 base, vec2 p) {
  float drifts = spots(p / 47.0) + 0.5 * spots(p / 13.0 + 30.0);
  if (base.b > 0.62) return base * (1.0 + 0.05 * drifts * vec3(1.3, 1.0, 0.6)); // on snow, only a little blue
  base *= 1.0 + 0.15 * spots(p / 47.0) + 0.12 * spots(p / 13.0 + 30.0) + 0.09 * spots(p / 3.1 + 60.0);
  base = mix(base, base * vec3(1.4, 1.14, 0.8), 0.6 * smoothstep(0.0, 0.8, spots(p / 33.0 + 90.0)));
  return mix(base, base * vec3(0.68, 0.9, 0.7), 0.6 * smoothstep(0.1, 0.8, spots(p / 19.0 + 140.0)));
}
`;

/** Leaves and blades are thin: both sides get the light that their plant gets there. */
const SOFT_LIGHT = "normal = normalize(vNormal);\nnonPerturbedNormal = normal;";

/** The sun shines through leaves, most for who looks towards it. */
const throughLeaves = (where: string) => `
  #if NUM_DIR_LIGHTS > 0
    if (${where}) {
      float through = pow(max(0.0, dot(-geometryViewDir, directLight.direction)), 3.0) + 0.12;
      reflectedLight.directDiffuse += 0.19 * through * directLight.color * diffuseColor.rgb * vec3(1.05, 1.0, 0.55);
    }
  #endif`;

/**
 * Trunks use the corner of the picture of leaves, and are only that. Bark has deep furrows from top to bottom, and that of a
 * birch dark stripes across. Leaves let the sun through, and everything moves a little in the wind, most at the top.
 */
const TREE = {
  vertex: {
    common: "uniform float time;\nvarying vec3 vTree;",
    begin_vertex: `
      vTree = mat3(instanceMatrix) * position;
      vec2 stands = instanceMatrix[3].xz + modelMatrix[3].xz;
      float gust = 0.6 + 0.4 * sin(time * 0.31 + stands.x * 0.02 + stands.y * 0.03);
      transformed.xz += 0.011 * gust * position.y * position.y * vec2(sin(time * 1.1 + stands.x * 0.3), sin(time * 0.9 + stands.y * 0.3));
      if (max(uv.x, uv.y) > 0.01) transformed.y += 0.0035 * gust * sin(time * 2.7 + dot(position, vec3(31.0, 17.0, 23.0)) + stands.x);`,
  },
  fragment: {
    common: `varying vec3 vTree;\n${SPOTS}`,
    color_fragment: `
      float furrows = 0.0;
      bool isBark = max(vMapUv.x, vMapUv.y) < 0.01;
      if (isBark) {
        float close = 1.0 - smoothstep(12.0, 45.0, vFogDepth);
        bool isBirch = min(diffuseColor.r, diffuseColor.b) > 0.4;
        float around = vTree.x + 0.7 * vTree.z + 0.05 * spots(vTree.zy * 2.0);
        if (isBirch) {
          float stripes = smoothstep(0.25, 0.5, spots(vec2(around * 5.0, vTree.y * 6.5)) - 0.12 * spots(vec2(around * 20.0, vTree.y * 9.0)));
          diffuseColor.rgb *= 1.0 - 0.8 * max(stripes, 1.0 - smoothstep(0.1, 0.9, vTree.y + 0.3 * spots(vec2(around * 9.0, 1.0))));
        } else if (close > 0.0) {
          furrows = close * (spots(vec2(around * 13.0, vTree.y * 2.2)) + 0.5 * spots(vec2(around * 31.0, vTree.y * 5.0)));
          diffuseColor.rgb *= 1.0 + 0.3 * furrows;
        }
      }
      float barkRelief = 0.018 * furrows;`,
    normal_fragment_maps: bend("barkRelief", 0.8),
    lights_fragment_begin: throughLeaves("!isBark"),
  },
};

const FURROWS = "furrows = close * (spots(vec2(around * 13.0, vTree.y * 2.2)) + 0.5 * spots(vec2(around * 31.0, vTree.y * 5.0)));";
/** The same, with the bark of a photograph. The white bark of a birch keeps its own stripes. */
const PHOTO_TREE = {
  ...TREE.fragment,
  common: `uniform sampler2D barkPhoto;\n${TREE.fragment.common}`,
  color_fragment: TREE.fragment.color_fragment.replace(FURROWS, `
          vec4 seen = texture2D(barkPhoto, vec2(around * 0.8, vTree.y * 0.55));
          diffuseColor.rgb *= mix(vec3(1.0), pow(seen.rgb * 2.0, vec3(1.8)), close);
          furrows = close * (4.0 * seen.a - 3.0);`),
};

/** One stretch of the road with everything beside it, ready to be drawn. */
interface Piece {
  group: Group;
  spots: Map<string, Spots>;
  lampHeads: Vector3[];
}

/** The road, the land and everything that grows, lies or stands on it. It is made while the rider goes along. */
export class Landscape {
  readonly group = new Group();
  private world: World;
  private climate: Climate;
  private treeKinds: TreeKind[];
  private rockForms: number;
  readonly streetLamps: StreetLamps;
  private roadside: RoadsideModels;
  private tarmac: MeshLambertMaterial;
  private painted = roadsideMaterial();
  private roadStyle: RoadStyle;
  private roadPosts: RoadPosts;
  private verge: MeshLambertMaterial;
  private landMaterial: MeshLambertMaterial;
  /** For what lies on the land. */
  private wayMaterial: MeshLambertMaterial;
  private pitchMaterial: MeshLambertMaterial;
  private riverMaterial: MeshLambertMaterial;
  private tiles = new Map<string, { mesh: Mesh; colors: Color[] }>();
  private pieces = new Map<number, Piece>();
  /** What is drawn of each kind of thing: the same kind in several shapes, for near and far away. */
  private crowds = new Map<string, Crowd[]>();
  private time: IUniform<number> = { value: 0 };
  private chosen: View | undefined;
  private hasChanged = false;
  /** The kinds of things of which the ones to draw are still to be chosen. */
  private toChoose: string[] = [];
  /** What is being made, in small parts. */
  private work: Generator<void> | undefined;
  private grassM: IUniform<number> = { value: DETAIL.beautiful.grassM };
  private color = new Color();
  private rockTint: Color;
  private cropM: IUniform<number> = { value: 0 };

  constructor(world: World, grain: Texture, routeName: string, detail: Detail, closeUp?: CloseUp) {
    this.world = world;
    this.rockForms = closeUp ? ROCK_FORMS : 3;
    this.roadside = new RoadsideModels(ROAD_WIDTH_M, routeName, world.region, world.houses, world.country, closeUp);
    this.roadStyle = world.street.isOld ? { ...roadStyleOf(world.country), middle: undefined, edge: undefined } : roadStyleOf(world.country); // no lines in a narrow street
    this.roadPosts = new RoadPosts(this.roadStyle);
    this.streetLamps = new StreetLamps(world.region);
    const isInSnow = world.land.ground?.climate === "antarctic";
    this.tarmac = tarmacMaterial(world.road.isLoop ? world.road.lengthM : 1e9, grain, isInSnow, closeUp, world.land.hasLimestone);
    this.verge = vergeMaterial(grain, isInSnow, closeUp, world.land.hasLimestone, soilOf(world.region));
    this.landMaterial = landMaterial(grain, this.time, world.land.hasLimestone, closeUp, soilOf(world.region));
    this.wayMaterial = onLand(wayMaterial(grain));
    this.pitchMaterial = onLand(pitchMaterial());
    this.riverMaterial = onLand(riverMaterial(this.time));

    // Shadows come from the simplest form of a tree. Leaves get no shadows themselves: that would be slow, and
    // too dark. Their light depends on where in the crown they are.
    const unseen = new MeshLambertMaterial({ colorWrite: false, depthWrite: false });
    const drawn = twigTexture();
    const twigs = closeUp?.pictures.twigs ?? drawn;
    const leavesOf = (map: Texture) => weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, map, alphaTest: 0.4, alphaToCoverage: true }), { time: this.time, ...(closeUp && uniformsOf(closeUp, "bark")) }, TREE.vertex, { ...(closeUp ? PHOTO_TREE : TREE.fragment), normal_fragment_begin: SOFT_LIGHT }), "snowHere *= 0.85;");
    const [leaves, pines, palms] = [twigs, closeUp?.pictures.pines ?? drawn, drawn].map(leavesOf) as [MeshLambertMaterial, MeshLambertMaterial, MeshLambertMaterial];
    const ofKind: Partial<Record<TreeKind, MeshLambertMaterial>> = { pine: pines, umbrella: pines, cypress: pines, palm: palms, cactus: palms };
    const bushes = weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, map: twigs, alphaTest: 0.4, alphaToCoverage: true }), {}, {}, { normal_fragment_begin: SOFT_LIGHT }), "snowHere *= 0.85;");
    // Further away there are no twigs, only solid shapes: a graphics card does much less for what is hidden behind them.
    const solid = weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), {}, {}, { normal_fragment_begin: SOFT_LIGHT, lights_fragment_begin: throughLeaves("true") }), "snowHere *= 0.85;");
    // How far away each is drawn, is up to setDetail().
    const casts = { casts: true, onlyInView: false };
    this.climate = world.land.ground?.climate ?? "temperate";
    this.treeKinds = treesOf(this.climate, world.land.ground && world.country);
    for (const kind of this.treeKinds) {
      // Two forms of each kind, so that neighbours differ.
      for (const form of [0, 1]) {
        this.crowds.set(`${kind}${form}`, [
          new Crowd(this.group, treeShape(kind, 2, 11 + form), ofKind[kind] ?? leaves, 0, 0, { varies: true }),
          new Crowd(this.group, treeShape(kind, 1, 11 + form), ofKind[kind] ?? leaves, 0, 0, { varies: true }),
          new Crowd(this.group, treeShape(kind, 0, 11 + form), solid, 0, 0, { shrinks: true, varies: true }),
          new Crowd(this.group, treeShape(kind, 0, 11 + form, true), unseen, 0, 0, { ...casts, varies: true }),
          new Crowd(this.group, treeShape(kind, 0, 11 + form), unseen, 0, 0, { ...casts, varies: true }),
        ]);
      }
    }
    this.rockTint = world.land.hasLimestone ? new Color(1, 1, 1) : rockTint(world.region);
    const special = specialBushOf(world.region);
    const tint = BUSH_TINTS[this.climate];
    const addBush = (kind: string, shape: (isDetailed: boolean) => BufferGeometry) =>
      this.crowds.set(kind, [new Crowd(this.group, shape(true), bushes, 0, 0), new Crowd(this.group, shape(false), bushes, 0, 0), new Crowd(this.group, shape(false), unseen, 0, 0, casts)]);
    addBush("bush", (isDetailed) => bushShape(isDetailed, 21, tint));
    if (special === "agave") addBush("bush special", agaveShape);
    else if (special !== undefined) addBush("bush special", (isDetailed) => bushShape(isDetailed, 22, tint, new Color(special)));
    const stone = lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), {},
      { common: "varying vec3 vStone;", begin_vertex: "vStone = mat3(instanceMatrix) * position;" }, {
        common: `varying vec3 vStone;\n${SPOTS}`,
        color_fragment: `
          float stoneRelief = (1.0 - smoothstep(15.0, 60.0, vFogDepth)) * (0.03 * spots(vStone.xy * 3.0 + vStone.z * 2.0) + 0.012 * spots(vStone.zy * 9.0 + vStone.x * 7.0));
          diffuseColor.rgb *= 1.0 + 6.0 * stoneRelief;`,
        normal_fragment_maps: bend("stoneRelief"),
      })));
    const boulders = closeUp && boulderMaterial(closeUp);
    for (let form = 0; form < this.rockForms; form++) this.crowds.set(`rock${form}`, closeUp ? [0, 1].map((level) =>
      new Crowd(this.group, closeUp.stones.get(`rock${form}_${level}`)!, boulders!, 0, 0, { casts: true, receives: true })) : [new Crowd(this.group, rockShape(31 + form), stone, 0, 500, { casts: true, receives: true })]);

    const animal = animalOf(world.land.ground);
    if (animal) {
      const fur = lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true }), { time: this.time }, {
        common: "uniform float time;",
        // Penguins waddle where they stand, each at its own moment. A bear only breathes.
        begin_vertex: animal === "penguin"
          ? "float step = time * 5.0 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;\ntransformed.z += 0.13 * position.y * sin(step);\ntransformed.y += 0.025 * abs(cos(step));"
          : "transformed.y += 0.02 * smoothstep(0.6, 1.4, position.y) * sin(time * 1.4 + instanceMatrix[3].x);",
      }, {}), "snowHere *= 0.1;"));
      this.crowds.set("animal", [new Crowd(this.group, animalShape(animal), fur, 0, 0, { casts: true, receives: true })]);
      this.crowds.set("iceberg", [new Crowd(this.group, rockShape(37), stone, 0, 0, { receives: true, varies: true })]);
    }

    // Small plants grow out of the ground as the rider comes closer, and move in the wind.
    const small = {
      common: `${MEADOW}\nuniform float time;\nuniform float grassM;`,
      begin_vertex: `
        vec2 stands = instanceMatrix[3].xz + modelMatrix[3].xz;
        vPlace = vec2(stands.x, -stands.y);
        transformed *= 1.0 - smoothstep(0.55, 1.0, distance(cameraPosition.xz, stands) / grassM);
        transformed.x += 0.16 * position.y * position.y * sin(time * 1.7 + stands.x * 0.35 + stands.y * 0.2);`,
    };
    const bladesLook = { common: MEADOW, color_fragment: "diffuseColor.rgb = meadow(diffuseColor.rgb, vPlace);", normal_fragment_begin: SOFT_LIGHT };
    const blades = closeUp ? clumpMaterial(closeUp, { time: this.time, grassM: this.grassM }, small, bladesLook) : lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), { time: this.time, grassM: this.grassM }, small, bladesLook), "snowHere *= 0.8;"));
    const petals = lampLit(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), { time: this.time, grassM: this.grassM }, small, { normal_fragment_begin: SOFT_LIGHT }));
    this.crowds.set("tuft", [true, false].map((isDetailed) => new Crowd(this.group, closeUp ? clumpShape(isDetailed) : tuftShape(isDetailed), blades, 0, 0, { receives: true })));
    for (const [kind, flower] of Object.entries(flowersOf(world.region))) {
      this.crowds.set(kind, [new Crowd(this.group, flowerShape(flower), petals, 0, 0, { receives: true })]);
    }
    // Crops move in the wind too, but are seen from further away than grass.
    const stalks = lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), { time: this.time, grassM: this.cropM }, small, { normal_fragment_begin: SOFT_LIGHT }), "snowHere *= 0.85;"));
    for (const kind of cropsOf(world.country, world.region)) {
      const material = LEAFY_CROPS.includes(kind) ? bushes : stalks;
      this.crowds.set(`crop ${kind}`, [new Crowd(this.group, cropShape(kind, true), material, 0, 0, { receives: true }), new Crowd(this.group, cropShape(kind, false), material, 0, 0, { receives: true, shrinks: true })]);
    }
    this.setDetail(detail);
  }

  /** Also possible during a ride. */
  setDetail({ treeDetail, grassM, grassPart, shadowM }: Detail): void {
    // A real forest has many more trees, which hide each other: simpler ones will do closer by.
    const part = treeDetail * (this.world.land.ground?.hasCovers ? 0.5 : 1);
    const [near, middle, castsM] = [NEAR_M * part, MIDDLE_M * part, shadowM + CASTS_M];
    const bladesM = BLADES_M * treeDetail;
    const roundM = ROUND_SHADOW_M * treeDetail;
    for (const [kind, crowds] of this.crowds) {
      const reaches = this.treeKinds.some((tree) => kind.startsWith(tree)) ? [[0, near], [near, middle], [middle, FAR_M], [0, roundM], [roundM, castsM]]
        : kind.startsWith("bush") ? [[0, NEAR_M * treeDetail], [NEAR_M * treeDetail, 500], [0, Math.min(NEAR_M, castsM)]]
          : kind.startsWith("crop") ? [[0, CROPS_NEAR_M * treeDetail], [CROPS_NEAR_M * treeDetail, CROPS_M * (0.4 + 0.6 * treeDetail)]] : kind.startsWith("rock") ? (crowds.length > 1 ? [[0, 45], [45, 500]] : [[0, 500]]) : kind === "animal" ? [[0, 450]] : kind === "iceberg" ? [[0, FAR_M]] : kind === "tuft" ? [[0, bladesM, grassPart], [bladesM, grassM, grassPart]] : [[0, grassM, grassPart]];
      crowds.forEach((crowd, i) => crowd.setReach(...(reaches[i] as [number, number, number?])));
    }
    this.grassM.value = grassM;
    this.cropM.value = 2 * CROPS_M; // the crowd itself makes them smaller where they end
    this.hasChanged = true;
  }

  /** Makes what comes into sight, a little for each picture, and removes what is left behind. */
  update(camera: Camera & { position: Vector3; aspect: number; fov: number }, elapsedS: number): void {
    this.time.value += elapsedS;
    const [east, north] = [camera.position.x, -camera.position.z];
    const isNew = this.chosen === undefined || Math.hypot(camera.position.x - this.chosen.x, camera.position.z - this.chosen.z) > 500;
    // At the start, or after a jump, everything is needed at once.
    const workMs = isNew ? Infinity : WORK_MS;
    while (this.makeNext(east, north, workMs) && isNew);

    const [, , , , , , , , ahead0, , ahead2] = camera.matrixWorld.elements;
    const size = Math.hypot(ahead0!, ahead2!) || 1;
    const view: View = {
      x: camera.position.x, z: camera.position.z, aheadX: -ahead0! / size, aheadZ: -ahead2! / size,
      wide: Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.15,
    };
    const old = this.chosen;
    const hasMoved = !old || Math.hypot(view.x - old.x, view.z - old.z) > CHOOSE_EVERY_M || Math.abs(view.wide - old.wide) > 0.03 * old.wide
      || Math.abs(view.aheadX * old.aheadZ - view.aheadZ * old.aheadX) > CHOOSE_TURN;
    if (this.toChoose.length === 0 && (hasMoved || this.hasChanged)) {
      this.hasChanged = false;
      this.chosen = view;
      this.removeFar(east, north);
      this.toChoose = [...this.crowds.keys()];
    }
    if (this.toChoose.length === 0) return;
    const [originX, originZ] = [Math.round(view.x / 100) * 100, Math.round(view.z / 100) * 100];
    const pieces = [...this.pieces.values()];
    // One kind after another. A few pictures later is soon enough, because a little more is drawn than can be seen.
    const until = performance.now() + workMs;
    do {
      const kind = this.toChoose.shift()!;
      const spots = pieces.flatMap((piece) => piece.spots.get(kind) ?? []);
      for (const crowd of this.crowds.get(kind)!) crowd.choose(spots, view, originX, originZ);
    } while (this.toChoose.length > 0 && performance.now() < until);
  }

  /** Shows one of everything that can come during a ride, until the returned function is called. */
  showSamples(): () => void {
    const samples = new Group();
    const place: Place = { east: 0, north: 0, height: 0, sizeM: 1, turn: 0 };
    const sightKinds = Object.values(sightsOf(this.world.country, this.world.region)).flat();
    this.roadside.addTo(samples, {
      arches: [{ ...place, text: "START" }], signs: [{ ...place, sign: { kind: "distance", km: 1 } }, { ...place, sign: { kind: "bend", isLeft: true } }],
      fences: [[place, { ...place, east: 3 }]], gardens: [], cars: [{ ...place, distanceM: 0, climbs: 0, look: 0 }], houses: [{ ...place, kind: "house", lowestM: 0 }], buildings: [], sights: sightKinds.flatMap((kind) => [0, 0.25, 0.5, 0.75].map((east) => ({ ...place, east, kind }))), lamps: [], posts: [],
      treats: treatsOf(this.world.country).map((kind) => ({ ...place, kind })),
    }, 0);
    this.streetLamps.addTo(samples, [place]);
    this.roadPosts.addTo(samples, [{ ...place, side: 1, isNear: true }]);
    for (const material of [this.wayMaterial, this.pitchMaterial, this.riverMaterial, this.painted]) {
      const mesh = new Mesh(new BoxGeometry(), material);
      mesh.receiveShadow = true;
      samples.add(mesh);
    }
    samples.traverse((part) => (part.frustumCulled = false));
    this.group.add(samples);
    const hide = [...this.crowds.values()].flat().map((crowd) => crowd.showAnyway());
    return () => {
      this.group.remove(samples);
      for (const each of hide) each();
    };
  }

  /** Where the light of the street lamps comes from. */
  get lampHeads(): Vector3[] {
    return [...this.pieces.values()].flatMap(({ lampHeads }) => lampHeads);
  }

  /** Works for a moment on the nearest thing that is missing. Returns false if there is nothing to do. */
  private makeNext(east: number, north: number, workMs: number): boolean {
    this.work ??= this.findWork(east, north);
    if (!this.work) return false;
    const until = performance.now() + workMs;
    do {
      if (this.work.next().done) this.work = undefined;
    } while (this.work && performance.now() < until);
    return true;
  }

  private findWork(east: number, north: number): Generator<void> | undefined {
    const { land, stretches } = this.world;
    let nearest: { awayM: number; make: () => Generator<void> } | undefined;
    const consider = (awayM: number, make: () => Generator<void>) => {
      if (!nearest || awayM < nearest.awayM) nearest = { awayM, make };
    };
    const reach = Math.ceil(PREPARE_M / TILE_M);
    const [middleColumn, middleRow] = [Math.floor(east / TILE_M), Math.floor(north / TILE_M)];
    for (let column = middleColumn - reach; column <= middleColumn + reach; column++) {
      for (let row = middleRow - reach; row <= middleRow + reach; row++) {
        const outside = (low: number, at: number) => Math.max(0, low - at, at - low - TILE_M);
        const awayM = Math.hypot(outside(column * TILE_M, east), outside(row * TILE_M, north));
        if (awayM < PREPARE_M && !land.hasTile(column, row)) consider(awayM - (PREPARE_M - STRETCH_M), () => land.prepare(column, row));
        else if (awayM < FAR_M && !this.tiles.has(`${column} ${row}`)) consider(awayM, () => this.makeTile(column, row));
      }
    }
    stretches.forEach((middle, i) => {
      const awayM = Math.hypot(middle.east - east, middle.north - north);
      if (awayM < STRETCH_M && !this.pieces.has(i)) consider(awayM, () => this.addPiece(i));
    });
    return nearest?.make();
  }

  private *makeTile(column: number, row: number): Generator<void> {
    if (!this.world.land.hasTile(column, row)) yield* this.world.land.prepare(column, row);
    this.addTile(column, row);
  }

  private addTile(column: number, row: number): { colors: Color[] } {
    const key = `${column} ${row}`;
    const known = this.tiles.get(key);
    if (known) return known;
    const { land } = this.world;
    const colors: Color[] = [];
    const tile = land.tile(column, row);
    const { spans, road } = this.world;
    const holes = (spans?.all ?? []).flatMap((span) => {
      const near = [span.from, span.to].some((i) => Math.hypot(road.drawn[i]!.east - tile.east - TILE_M / 2, road.drawn[i]!.north - tile.north - TILE_M / 2) < TILE_M + span.lengthM);
      return near ? holesFor(this.world, span) : [];
    });
    const mesh = landMesh(land, tile, colors, this.landMaterial, holes);
    this.group.add(mesh);
    const made = { mesh, colors };
    this.tiles.set(key, made);
    return made;
  }

  private *addPiece(index: number): Generator<void> {
    const { world, color } = this;
    const stretch = yield* world.stretchInParts(index);
    yield;
    const group = new Group();
    for (const mesh of roadMeshes(world, stretch, this.tarmac, this.painted, this.verge, this.roadStyle)) group.add(mesh);
    yield;
    const origin = world.stretches[index]!;
    for (const mesh of yield* wayMeshes(world, index, origin, this.wayMaterial, this.riverMaterial)) group.add(mesh);
    yield;
    for (const mesh of pitchMeshes(world, index, origin, this.pitchMaterial, this.painted)) group.add(mesh);
    for (const mesh of stoneworks(world, index, stretch.from, stretch.to, origin, this.painted)) group.add(mesh);
    world.road.turns?.forEach((turn, i) => {
      const { drawn, lengthM } = world.road;
      const isHere = i === 0 ? index === 0 : index === world.stretches.length - 1;
      if (!isHere) return;
      // The painted edges of the road stop at one of its samples.
      const beyond = drawn.map(({ distanceM }) => (i === 0 ? -distanceM : distanceM - lengthM)).filter((awayM) => awayM < turn.linkM - MOUTH_M);
      const edgesToM = beyond.reduce((a, b) => Math.max(a, b));
      for (const mesh of roundaboutMeshes(turn, turn.linkM - edgesToM, surfaceAt(world.surfaces, i === 0 ? 0 : lengthM), this.tarmac, this.painted, this.roadStyle.edge?.color)) group.add(mesh);
    });
    yield;
    this.roadside.addTo(group, stretch.roadside, index);
    this.roadPosts.addTo(group, stretch.roadside.posts);
    yield;
    const lampHeads = this.streetLamps.addTo(group, stretch.roadside.lamps);

    const spots = new Map<string, Spots>();
    const add = (kind: string, places: Place[], colorAt: (place: Place, color: Color) => void) => {
      if (places.length > 0) spots.set(kind, makeSpots(places, colorAt, color));
    };
    const half = (places: Place[], form: number, forms: number) => places.filter((_, i) => i % forms === form);
    for (const kind of this.treeKinds) {
      const trees = stretch.trees.filter((tree) => tree.kind === kind);
      for (const form of [0, 1]) add(`${kind}${form}`, half(trees, form, 2), varied);
    }
    const isSpecial = (i: number) => i % 3 === 0 && this.crowds.has("bush special");
    add("bush", stretch.bushes.filter((_, i) => !isSpecial(i)), varied);
    add("bush special", stretch.bushes.filter((_, i) => isSpecial(i)), varied);
    for (let form = 0; form < this.rockForms; form++) add(`rock${form}`, half(stretch.rocks, form, this.rockForms), world.land.volcano ? blackened : this.stained);
    for (const kind of cropsOf(world.country, world.region)) add(`crop ${kind}`, stretch.crops.filter((crop) => crop.kind === kind), slightlyVaried);
    for (const kind of ["daisy", "buttercup", "poppy", "bellflower"] as const) add(kind, stretch.flowers.filter((flower) => flower.kind === kind), () => {});
    add("animal", stretch.animals, varied);
    add("iceberg", stretch.icebergs, iced);
    const tufts: Place[] = [];
    for (let i = 0; i < stretch.grass.length; i += GRASS_FIELDS) {
      const [east, north, height, sizeM, turn] = stretch.grass.subarray(i, i + GRASS_FIELDS) as unknown as [number, number, number, number, number];
      tufts.push({ east, north, height, sizeM, turn });
    }
    yield;
    add("tuft", tufts, this.landColorAt);
    this.group.add(group);
    this.pieces.set(index, { group, spots, lampHeads });
    this.hasChanged = true;
  }

  /** Loose stones have the colour of the rock there. */
  private stained = (place: Place, color: Color): void => {
    varied(place, color);
    color.multiply(this.rockTint);
  };

  /** The colour between the four corners around a place, so that grass has the colour of the land below it. */
  private landColorAt = ({ east, north }: Place, color: Color): void => {
    const [tileColumn, tileRow] = [Math.floor(east / TILE_M), Math.floor(north / TILE_M)];
    const { colors } = this.addTile(tileColumn, tileRow);
    const [x, y] = [east / CELL_M - tileColumn * TILE_CELLS, north / CELL_M - tileRow * TILE_CELLS];
    const [column, row] = [Math.min(TILE_CELLS - 1, Math.floor(x)), Math.min(TILE_CELLS - 1, Math.floor(y))];
    const corner = (c: number, r: number) => colors[(row + r) * (TILE_CELLS + 1) + column + c]!;
    color.copy(corner(0, 0)).lerp(corner(1, 0), x - column);
    color.lerp(corner(0, 1).clone().lerp(corner(1, 1), x - column), y - row);
  };

  private removeFar(east: number, north: number): void {
    const remove = (thing: Object3D) => {
      this.group.remove(thing);
      thing.traverse((part) => {
        if (part instanceof Points) part.geometry.dispose();
        if (!(part instanceof Mesh)) return;
        if (part.userData["isShared"]) return part.dispose();
        part.geometry.dispose();
        if ("dispose" in part && typeof part.dispose === "function") part.dispose();
        for (const material of [part.material].flat()) if (material.map) [material.map, material].forEach((used) => used.dispose());
      });
    };
    for (const [key, { mesh }] of this.tiles) {
      if (Math.hypot(mesh.position.x + TILE_M / 2 - east, mesh.position.z - TILE_M / 2 + north) < FAR_M + TILE_M * 1.5) continue;
      remove(mesh);
      this.tiles.delete(key);
    }
    for (const [index, { group }] of this.pieces) {
      const middle = this.world.stretches[index]!;
      if (Math.hypot(middle.east - east, middle.north - north) < STRETCH_M + 200) continue;
      remove(group);
      this.pieces.delete(index);
    }
    this.world.land.forget(east, north, FORGET_M);
  }
}

const BUSH_TINTS: Record<Climate, Color> = {
  temperate: new Color(1, 1, 1), tropical: new Color(0.7, 0.95, 0.75), mediterranean: new Color(1.15, 0.98, 1.15), dry: new Color(1.6, 1.15, 1.35), northern: new Color(1.05, 0.9, 0.85), arctic: new Color(1, 1, 1), antarctic: new Color(1, 1, 1),
};

/** Every plant a little lighter, darker, yellower or greener than the next. */
function varied({ turn }: Place, color: Color): void {
  const [a, b] = [Math.sin(turn * 57), Math.sin(turn * 131)];
  color.setRGB(1 + 0.14 * a + 0.09 * b, 1 + 0.14 * a, 1 + 0.12 * a - 0.08 * b);
}

/** Plants of one crop hardly differ. */
function slightlyVaried({ sizeM }: Place, color: Color): void {
  color.setScalar(1 + 0.9 * (sizeM - 1));
}

/** Lumps of old lava. The colour of a rock itself is much lighter, and is multiplied by this. */
function blackened(place: Place, color: Color): void {
  varied(place, color);
  color.multiply(BASALT).multiplyScalar(5);
}

/** White with a little blue, on a rock that is grey by itself. */
function iced({ turn }: Place, color: Color): void {
  const light = 2.7 + 0.35 * Math.sin(turn * 57);
  color.setRGB(light * 0.88, light * 1.0, light * 1.16);
}

/** Wins from the land that it lies on, also far away where the graphics card cannot see which is higher. */
function onLand(material: MeshLambertMaterial): MeshLambertMaterial {
  return Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
}

/** Draws one tile, without the holes. Also puts the colours of its corners in `colors`, row by row from the south. */
function landMesh(land: Land, { east, north, heights }: LandTile, colors: Color[], material: MeshLambertMaterial, holes: Hole[]): Mesh {
  const [positions, normals, water, paved, indices]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  const at = (column: number, row: number) => heights[(row + 1) * TILE_ROW + column + 1]!;
  const row1 = TILE_CELLS + 1;
  for (let row = 0; row <= TILE_CELLS; row++) {
    for (let column = 0; column <= TILE_CELLS; column++) {
      const height = at(column, row);
      positions.push(column * CELL_M, height, -row * CELL_M);
      const [x, z] = [at(column - 1, row) - at(column + 1, row), at(column, row + 1) - at(column, row - 1)];
      const size = Math.hypot(x, 2 * CELL_M, z);
      normals.push(x / size, (2 * CELL_M) / size, z / size);
      const [x0, y0] = [east + column * CELL_M, north + row * CELL_M];
      const cover = land.coverAt(x0, y0);
      const up = (2 * CELL_M) / size;
      water.push(landKind(land, cover, x0, y0, height, up));
      paved.push(Number(cover === "paved"));
      colors.push(landColor(land, cover, x0, y0, height, up));
      if (row === TILE_CELLS || column === TILE_CELLS) continue;
      const corner = row * row1 + column;
      // The same two triangles as in Land.heightAt().
      indices.push(corner, corner + 1, corner + row1, corner + 1, corner + row1 + 1, corner + row1);
    }
  }
  for (const hole of holes) cutOut(hole, { east, north }, positions, normals, water, paved, colors, indices);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors.flatMap((color) => color.toArray()), 3));
  geometry.setAttribute("water", new Float32BufferAttribute(water, 1));
  geometry.setAttribute("paved", new Float32BufferAttribute(paved, 1));
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(east, 0, -north);
  mesh.receiveShadow = true;
  return mesh;
}

/** Takes a hole out of the triangles of a tile, and adds the places along its edge. */
function cutOut({ corners: hole, topM }: Hole, corner: Flat, positions: number[], normals: number[], water: number[], paved: number[], colors: Color[], indices: number[]): void {
  const flat = (i: number): Flat => ({ east: corner.east + positions[i * 3]!, north: corner.north - positions[i * 3 + 2]! });
  const [west, east] = [Math.min(...hole.map((p) => p.east)), Math.max(...hole.map((p) => p.east))];
  const [south, north] = [Math.min(...hole.map((p) => p.north)), Math.max(...hole.map((p) => p.north))];
  for (let at = indices.length - 3; at >= 0; at -= 3) {
    const triangle = indices.slice(at, at + 3) as [number, number, number];
    const [a, b, c] = triangle.map(flat) as [Flat, Flat, Flat];
    if (Math.max(a.east, b.east, c.east) <= west || Math.min(a.east, b.east, c.east) >= east) continue;
    if (Math.max(a.north, b.north, c.north) <= south || Math.min(a.north, b.north, c.north) >= north) continue;
    const size = (b.east - a.east) * (c.north - a.north) - (c.east - a.east) * (b.north - a.north);
    if (Math.abs(size) < 1e-6) continue;
    const shares = (place: Flat) => {
      const v = ((place.east - a.east) * (c.north - a.north) - (c.east - a.east) * (place.north - a.north)) / size;
      const w = ((b.east - a.east) * (place.north - a.north) - (place.east - a.east) * (b.north - a.north)) / size;
      return [1 - v - w, v, w] as const;
    };
    const mixed = (values: number[], count: number, k: number, share: readonly number[]) => triangle.reduce((sum, i, n) => sum + values[i * count + k]! * share[n]!, 0);
    const parts = without([a, b, c], hole, (cut) => positivePart(cut, (place) => mixed(positions, 3, 1, shares(place)) - topM));
    if (parts.length === 1 && parts[0]![0] === a && parts[0]![1] === b && parts[0]![2] === c) continue;
    indices.splice(at, 3);
    for (const part of parts) {
      const first = positions.length / 3;
      for (const place of part) {
        const share = shares(place);
        const [position, normal] = [positions, normals].map((values) => [0, 1, 2].map((k) => mixed(values, 3, k, share))) as [number[], number[]];
        const color = new Color(0, 0, 0);
        share.forEach((part, k) => color.add(colors[triangle[k]!]!.clone().multiplyScalar(part)));
        water.push(mixed(water, 1, 0, share));
        paved.push(mixed(paved, 1, 0, share));
        positions.push(...position);
        normals.push(...normal);
        colors.push(color);
      }
      for (let k = 2; k < part.length; k++) indices.push(first, first + k - 1, first + k);
    }
  }
}

/**
 * Also used for land further away, where its small patches cannot be seen: they would flicker. Where `water` is 1 it
 * is water, with small waves, which mirrors the sky. Where `paved` is 1 it is the ground of a town.
 */
export function landMaterial(grain: Texture, time: IUniform<number>, hasLimestone = false, closeUp?: CloseUp, soil = "vec3(1.0)"): MeshLambertMaterial {
  return shiny(lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true }), { grain: { value: grain }, time, ...(closeUp && uniformsOf(closeUp, "ground", "limestone", "loose")) }, {
    common: "attribute float water;\nattribute float paved;\nvarying float vPaved;\nvarying float vWater;\nvarying vec3 vAway;\nvarying vec2 vPlace;",
    begin_vertex: "vPlace = vec2(position.x + modelMatrix[3].x, -position.z - modelMatrix[3].z);\nvWater = water;\nvPaved = paved;\nvAway = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;",
  }, {
    common: `uniform sampler2D grain;\nuniform float time;\nvarying float vWater;\nvarying float vPaved;\nvarying vec3 vAway;\n${MEADOW}${LAVA}${PAVING}${closeUp ? `uniform sampler2D groundPhoto, limestonePhoto, loosePhoto;\n${PHOTO}` : ""}`,
    color_fragment: `
      diffuseColor.rgb *= 1.0 + 0.1 * spots(vPlace / 170.0) + 0.1 * spots(vPlace / 610.0 + 20.0);
      vec3 plain = diffuseColor.rgb;
      float landRelief = 0.0; // metres that a place sticks out
      if (vFogDepth < 1000.0) {
        diffuseColor.rgb = meadow(diffuseColor.rgb, vPlace);
        diffuseColor.rgb *= 1.0 + 1.1 * (texture2D(grain, vPlace / 9.0).r - 0.5) + 0.9 * (texture2D(grain, vPlace.yx / 31.0).r - 0.5) + 0.1 * spots(vPlace / 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, plain, smoothstep(300.0, 1000.0, vFogDepth));
      }
      // Steep land: earth and stones come through the grass, and rock lies in layers.
      vec3 skyward_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      float steep = 1.0 - dot(normalize(vNormal), skyward_);
      if (steep > 0.06 && length(vAway) < 2500.0) {
        float highM = vAway.y + cameraPosition.y;
        float awayM = length(vAway);
        float fine = 1.0 - smoothstep(60.0, 260.0, awayM);
        vec2 side = vec2(vPlace.x + 0.6 * vPlace.y, highM);
        float bare = 0.35 * spots(vPlace / 9.0 + 11.0) + 0.35 * spots(vec2(side.x / 3.0, highM / 1.1));
        if (fine > 0.0) bare += 0.35 * fine * spots(vec2(side.x / 1.1, highM / 0.5));
        float shown = smoothstep(0.06, 0.3, steep) * (1.0 - smoothstep(500.0, 1500.0, awayM));
        vec3 earth = vec3(0.24, 0.2, 0.145) * ${soil} * (1.0 + 0.9 * fine * (texture2D(grain, vPlace / 5.0).r - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, earth, 0.55 * shown * smoothstep(-0.1, 0.7, bare + 0.5 * steep));
        float bent = highM + 2.5 * spots(side / 23.0);
        float layers = 0.6 * spots(vec2(side.x / 31.0, bent / 2.6));
        if (fine > 0.0) layers += 0.4 * fine * spots(vec2(side.x / 7.0, bent / 0.7));
        landRelief = 0.3 * fine * smoothstep(0.15, 0.4, steep) * (layers + 0.35 * bare);
        diffuseColor.rgb *= 1.0 + 0.32 * smoothstep(0.2, 0.42, steep) * layers * (1.0 - smoothstep(700.0, 2500.0, awayM));
      }
      vec3 lava = vec3(0.0);
      float pavedHere = smoothstep(0.35, 0.65, vPaved + 0.06 * spots(vPlace / 3.0));
      ${hasLimestone ? `${limestoneLand(closeUp !== undefined)}\nfloat heat = 0.0;` : `${closeUp ? PHOTO_LAND : ""}\nfloat heat = -vWater;`}
      if (heat > 0.01) {
        float crust;
        lava = lavaAt(vPlace, heat, time, length(vAway), crust);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.02, 0.021), smoothstep(0.03, 0.4, heat + 0.1 * spots(vPlace / 5.0)));
        landRelief += 0.16 * crust;
      }
      if (pavedHere > 0.0) {
        float joint;
        diffuseColor.rgb = mix(diffuseColor.rgb, paving(plain, vPlace, joint), pavedHere);
        landRelief = mix(landRelief, 0.006 * joint, pavedHere);
      }
      float wet = smoothstep(0.42, 0.58, vWater);
      if (wet > 0.0) {
        float away = length(vAway);
        // Small waves, which cannot be seen from far away.
        float waves = (spots(vPlace / vec2(1.9, 3.3) + time * 0.55) + spots(vPlace / vec2(4.1, 2.3) - time * 0.4)) * (1.0 - smoothstep(60.0, 500.0, away));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.085, 0.115), wet);
        landRelief = mix(landRelief, 0.035 * waves, wet);
      }`,
    normal_fragment_maps: bend("landRelief"),
    emissivemap_fragment: "totalEmissiveRadiance += lava;",
  }), `snowHere *= 1.0 - max(smoothstep(0.42, 0.58, vWater), smoothstep(0.05, 0.3, ${hasLimestone ? "0.0" : "-vWater"}));`)), "mirrors = wet; rough = mix(0.17, 0.3, smoothstep(50.0, 600.0, vFogDepth));");
}
