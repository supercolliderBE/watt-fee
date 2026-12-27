// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Object3D, PCFShadowMap,
  PerspectiveCamera, Quaternion, Scene, TorusGeometry, Vector3, WebGLRenderer, type Material,
} from "three";
import type { Ride, Rider } from "../core/ride/ride.ts";
import type { Road, RoadPoint } from "../core/route/route.ts";
import type { World } from "../world/generate.ts";
import { HAZE, Sky, SUN_DIRECTION } from "./sky.ts";

// The world uses east, north and height. In Three.js, x is east, y is up and z is south.

const VIEW_M = 1100;
const SHADOW_M = 130; // shadows are drawn this far around a point ahead of the rider
const SHADOW_PIXELS = 4096;
const WHEEL_M = 0.34;
const flat = (color: number) => new MeshLambertMaterial({ color, flatShading: true });

/** How the sun looks at the world, and back. */
const FROM_SUN_VIEW = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(SUN_DIRECTION, new Vector3(), new Vector3(0, 1, 0)));
const TO_SUN_VIEW = FROM_SUN_VIEW.clone().invert();

/** Draws a ride. It only reads the ride and the world, and decides nothing. */
export class RideView {
  private renderer = new WebGLRenderer({ antialias: true });
  private scene = new Scene();
  private sky = new Sky();
  private sun = new DirectionalLight(0xffe9c9, 3);
  private camera = new PerspectiveCamera(60, 1, 0.5, VIEW_M);
  private ride: Ride;
  private riders: { rider: Rider; model: RiderModel }[];

  constructor(parent: HTMLElement, ride: Ride, world: World) {
    this.ride = ride;
    parent.append(this.renderer.domElement);
    this.renderer.autoClear = false; // the sky is drawn first, and the world over it
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = new Fog(HAZE, 250, VIEW_M);
    const { shadow } = this.sun;
    shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
    Object.assign(shadow.camera, { left: -SHADOW_M, right: SHADOW_M, bottom: -SHADOW_M, top: SHADOW_M, near: 1, far: 600 });
    shadow.normalBias = 0.05;
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0xc4dcf5, 0x8f8a5c, 1.5));
    this.scene.add(landMesh(world.land), ...roadMeshes(ride.road, world.roadWidthM), ...treeMeshes(world.trees));
    this.riders = ride.riders.map((rider) => ({ rider, model: new RiderModel() }));
    for (const { model } of this.riders) {
      this.scene.add(model.group);
      model.group.traverse((part) => (part.castShadow = true));
    }
    const resize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);
  }

  /** `elapsedS` is the time since the last drawing, for the turning legs. */
  draw(elapsedS: number): void {
    const { road } = this.ride;
    for (const { rider, model } of this.riders) {
      const distanceM = this.ride.shownDistanceM(rider);
      model.update(road.at(distanceM), rider, distanceM, elapsedS);
    }
    const followedM = this.ride.shownDistanceM(this.ride.riders[0]!);
    const behind = road.at(followedM - 7);
    const here = road.at(followedM);
    const ahead = road.at(followedM + 8);
    // The camera hardly tilts with the road, so that a climb rises in front of the rider.
    // It looks down enough to keep the rider above the panel at the bottom of the screen.
    this.camera.position.set(behind.east, here.height + 3, -behind.north);
    this.camera.lookAt(ahead.east, here.height + 0.2 + (ahead.height - here.height) * 0.3, -ahead.north);
    this.lightAround(road.at(followedM + SHADOW_M * 0.6));
    this.renderer.clear();
    this.sky.draw(this.renderer, this.camera, elapsedS);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
  }

  /** Moves the sun along with the rider. It moves in whole shadow pixels, or the shadows' edges would shimmer. */
  private lightAround({ east, north, height }: RoadPoint): void {
    const pixelM = (2 * SHADOW_M) / SHADOW_PIXELS;
    const place = new Vector3(east, height, -north).applyQuaternion(TO_SUN_VIEW);
    place.set(Math.round(place.x / pixelM) * pixelM, Math.round(place.y / pixelM) * pixelM, place.z).applyQuaternion(FROM_SUN_VIEW);
    this.sun.target.position.copy(place);
    this.sun.position.copy(place).addScaledVector(SUN_DIRECTION, 300);
  }
}

function mesh(positions: number[], indices: number[], material: Material): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const made = new Mesh(geometry, material);
  made.receiveShadow = true;
  return made;
}

function landMesh({ east, north, cellM, columns, rows, heights }: World["land"]): Mesh {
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
  const land = mesh(positions, indices, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  // Steep land is rock, high land is dry grass, and the rest is green.
  const [green, dry, rock, color] = [new Color(0x7da453), new Color(0xb3a45e), new Color(0x8d8578), new Color()];
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const normals = land.geometry.getAttribute("normal");
  const colors = Array.from(heights).flatMap((height, i) => {
    color.copy(green).lerp(dry, Math.min(1, Math.max(0, (height - lowest - 25) / 90)));
    color.lerp(rock, Math.min(1, Math.max(0, (0.93 - normals.getY(i)) / 0.08)));
    return color.toArray();
  });
  land.geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return land;
}

function roadMeshes(road: Road, widthM: number): Mesh[] {
  const { samples } = road;
  /** A strip along the road, from `left` to `right` of its middle, at heights above it. */
  const strip = (left: number, leftUp: number, right: number, rightUp: number, color: number, isShown = (_: number) => true) => {
    const positions: number[] = [];
    const indices: number[] = [];
    samples.forEach((sample, i) => {
      for (const [side, up] of [[left, leftUp], [right, rightUp]] as const) {
        const { east, north } = beside(sample, side);
        positions.push(east, sample.height + up, -north);
      }
      if (!isShown(i)) return;
      const [a, b] = [i * 2, ((i + 1) % samples.length) * 2];
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    });
    return mesh(positions, indices, new MeshLambertMaterial({ color, side: DoubleSide }));
  };
  const half = widthM / 2;
  return [
    strip(-half, 0, half, 0, 0x55585c),
    strip(-half - 0.8, -0.8, -half, 0, 0x8a8264), // the sides, down into the land
    strip(half, 0, half + 0.8, -0.8, 0x8a8264),
    strip(-0.08, 0.03, 0.08, 0.03, 0xf2f2f2, (i) => i % 3 === 0),
    strip(-half + 0.2, 0.03, -half + 0.35, 0.03, 0xf2f2f2),
    strip(half - 0.35, 0.03, half - 0.2, 0.03, 0xf2f2f2),
  ];
}

const beside = ({ east, north, heading }: RoadPoint, rightM: number) => ({
  east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM,
});

function treeMeshes(trees: World["trees"]): InstancedMesh[] {
  const trunks = new InstancedMesh(new CylinderGeometry(0.04, 0.05, 0.3, 5), flat(0x6b4d33), trees.length);
  const tops = new InstancedMesh(new ConeGeometry(0.22, 0.8, 6), flat(0x3d6e3a), trees.length);
  const place = new Object3D();
  trees.forEach(({ east, north, height, sizeM }, i) => {
    place.scale.setScalar(sizeM);
    place.position.set(east, height + 0.1 * sizeM, -north);
    place.updateMatrix();
    trunks.setMatrixAt(i, place.matrix);
    place.position.y = height + 0.6 * sizeM;
    place.updateMatrix();
    tops.setMatrixAt(i, place.matrix);
  });
  for (const part of [trunks, tops]) part.castShadow = part.receiveShadow = true;
  return [trunks, tops];
}

/** A few boxes on two wheels. It is built facing east. */
class RiderModel {
  readonly group = new Group();
  private wheels: Mesh[];
  private legs: { thigh: Mesh; shin: Mesh; phase: number }[];
  private crankTurn = 0;

  constructor() {
    const [bike, shirt, skin, dark] = [flat(0xd1362f), flat(0x2358a8), flat(0xd9a27e), flat(0x222222)];
    this.wheels = [-0.5, 0.5].map((x) => {
      const wheel = new Mesh(new TorusGeometry(WHEEL_M, 0.025, 4, 16), dark);
      const spoke = new Mesh(new BoxGeometry(WHEEL_M * 2, 0.02, 0.02), dark);
      wheel.add(spoke, spoke.clone().rotateZ(Math.PI / 2));
      wheel.position.set(x, WHEEL_M, 0);
      return wheel;
    });
    const parts = [
      ...this.wheels,
      bar(bike, 0.05, 0, -0.5, 0.34, -0.08, 0.3), bar(bike, 0.05, 0, -0.08, 0.3, -0.18, 0.85),
      bar(bike, 0.05, 0, -0.08, 0.3, 0.38, 0.75), bar(bike, 0.05, 0, -0.15, 0.75, 0.38, 0.8), bar(bike, 0.05, 0, 0.5, 0.34, 0.38, 0.85),
      bar(shirt, 0.3, 0, -0.18, 0.95, 0.2, 1.38),
      bar(skin, 0.09, -0.2, 0.18, 1.32, 0.45, 0.95), bar(skin, 0.09, 0.2, 0.18, 1.32, 0.45, 0.95),
      box(skin, 0.18, 0.22, 0.18, 0.34, 1.5), box(bike, 0.28, 0.1, 0.22, 0.33, 1.64),
    ];
    this.legs = [0, Math.PI].map((phase) => ({ thigh: new Mesh(new BoxGeometry(1, 0.13, 0.12), dark), shin: new Mesh(new BoxGeometry(1, 0.09, 0.09), skin), phase }));
    this.group.add(...parts, ...this.legs.flatMap(({ thigh, shin }) => [thigh, shin]));
    this.group.rotation.order = "YZX";
  }

  update(road: RoadPoint, rider: Rider, distanceM: number, elapsedS: number): void {
    const { east, north } = beside(road, rider.position.offsetM);
    this.group.position.set(east, road.height, -north);
    this.group.rotation.y = road.heading;
    this.group.rotation.z = Math.atan(road.gradientPercent / 100);
    for (const wheel of this.wheels) wheel.rotation.z = -(distanceM / WHEEL_M) % (2 * Math.PI);
    this.crankTurn = (this.crankTurn + ((rider.cadenceRpm ?? 0) / 60) * elapsedS * 2 * Math.PI) % (2 * Math.PI);
    this.legs.forEach(({ thigh, shin, phase }, i) => {
      const side = i === 0 ? -0.1 : 0.1;
      const hip = { x: -0.18, y: 0.95 };
      const foot = { x: -0.08 + 0.17 * Math.cos(this.crankTurn + phase), y: 0.33 - 0.17 * Math.sin(this.crankTurn + phase) };
      const reach = Math.hypot(foot.x - hip.x, foot.y - hip.y);
      const bend = Math.sqrt(Math.max(0, 0.42 ** 2 - (reach / 2) ** 2)); // both halves of the leg are 0.42 m
      const knee = {
        x: (hip.x + foot.x) / 2 - ((foot.y - hip.y) / reach) * bend,
        y: (hip.y + foot.y) / 2 + ((foot.x - hip.x) / reach) * bend,
      };
      span(thigh, side, hip.x, hip.y, knee.x, knee.y);
      span(shin, side, knee.x, knee.y, foot.x, foot.y);
    });
  }
}

/** Places a box of length 1 between two points, seen from the side. */
function span(part: Mesh, side: number, x1: number, y1: number, x2: number, y2: number): void {
  part.position.set((x1 + x2) / 2, (y1 + y2) / 2, side);
  part.scale.x = Math.hypot(x2 - x1, y2 - y1);
  part.rotation.z = Math.atan2(y2 - y1, x2 - x1);
}

function bar(material: Material, thickness: number, side: number, x1: number, y1: number, x2: number, y2: number): Mesh {
  const part = new Mesh(new BoxGeometry(1, Math.min(thickness, 0.18), thickness), material);
  span(part, side, x1, y1, x2, y2);
  return part;
}

function box(material: Material, x: number, y: number, z: number, atX: number, atY: number): Mesh {
  const part = new Mesh(new BoxGeometry(x, y, z), material);
  part.position.set(atX, atY, 0);
  return part;
}
