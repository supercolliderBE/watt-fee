// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, HemisphereLight, Matrix4, Mesh, MeshLambertMaterial,
  PCFShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, type Material, type Texture,
} from "three";
import type { Ride, Rider } from "../core/ride/ride.ts";
import type { Road, RoadPoint } from "../core/route/route.ts";
import type { World } from "../world/generate.ts";
import { Landscape } from "./landscape.ts";
import { RiderModel } from "./rider-model.ts";
import { roadsideGroup } from "./roadside.ts";
import { grainTexture } from "./shading.ts";
import { HAZE, Sky, SUN_DIRECTION } from "./sky.ts";
import { tarmacMaterial } from "./tarmac.ts";

// The world uses east, north and height. In Three.js, x is east, y is up and z is south.

const VIEW_M = 1100;
const SHADOW_M = 130; // shadows are drawn this far around a point ahead of the rider
const SHADOW_PIXELS = 4096;
const MOST_PIXELS = 1.5; // for each point of the screen, in both directions; more costs much and hardly shows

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
  private landscape: Landscape;
  private ride: Ride;
  private riders: { rider: Rider; model: RiderModel }[];

  constructor(parent: HTMLElement, ride: Ride, world: World, routeName: string) {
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
    const grain = grainTexture(this.renderer.capabilities.getMaxAnisotropy());
    this.landscape = new Landscape(world, grain);
    this.scene.add(this.landscape.group, ...roadMeshes(ride.road, world.roadWidthM, grain), roadsideGroup(world.roadside, world.roadWidthM, routeName));
    this.riders = ride.riders.map((rider) => ({ rider, model: new RiderModel() }));
    for (const { model } of this.riders) {
      this.scene.add(model.group);
      model.group.traverse((part) => (part.castShadow = true));
    }
    const resize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(MOST_PIXELS, window.devicePixelRatio));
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
      const here = road.at(distanceM);
      const { east, north } = beside(here, rider.position.offsetM);
      model.group.position.set(east, here.height, -north);
      model.group.rotation.y = here.heading;
      model.group.rotation.z = Math.atan(here.gradientPercent / 100);
      model.move(distanceM, rider.cadenceRpm ?? 0, elapsedS);
    }
    const followedM = this.ride.shownDistanceM(this.ride.riders[0]!);
    const behind = road.at(followedM - 5);
    const here = road.at(followedM);
    const ahead = road.at(followedM + 8);
    // The camera hardly tilts with the road, so that a climb rises in front of the rider.
    // It looks down enough to keep the rider above the panel at the bottom of the screen.
    this.camera.position.set(behind.east, here.height + 2.5, -behind.north);
    this.camera.lookAt(ahead.east, here.height + 0.2 + (ahead.height - here.height) * 0.3, -ahead.north);
    this.landscape.update(this.camera.position, elapsedS);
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

function roadMeshes(road: Road, widthM: number, grain: Texture): Mesh[] {
  const { samples } = road;
  /** A strip along the road, from `left` to `right` of its middle, at heights above it. */
  const strip = (left: number, leftUp: number, right: number, rightUp: number, material: Material, isShown = (_: number) => true) => {
    const positions: number[] = [];
    const places: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= samples.length; i++) {
      const sample = samples[i % samples.length]!;
      for (const [side, up] of [[left, leftUp], [right, rightUp]] as const) {
        const { east, north } = beside(sample, side);
        positions.push(east, sample.height + up, -north);
        places.push(side, (i / samples.length) * road.lengthM);
      }
      if (i === samples.length || !isShown(i)) continue;
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const made = mesh(positions, indices, material);
    made.geometry.setAttribute("road", new Float32BufferAttribute(places, 2));
    return made;
  };
  const half = widthM / 2;
  const paint = new MeshLambertMaterial({ color: 0xe9e9e4, side: DoubleSide });
  const verge = new MeshLambertMaterial({ color: 0x8a8264, side: DoubleSide });
  return [
    strip(-half, 0, half, 0, tarmacMaterial(widthM, road.lengthM, grain)),
    strip(-half - 0.8, -0.8, -half, 0, verge), // the sides, down into the land
    strip(half, 0, half + 0.8, -0.8, verge),
    strip(-0.08, 0.03, 0.08, 0.03, paint, (i) => i % 3 === 0),
    strip(-half + 0.2, 0.03, -half + 0.35, 0.03, paint),
    strip(half - 0.35, 0.03, half - 0.2, 0.03, paint),
  ];
}

const beside = ({ east, north, heading }: RoadPoint, rightM: number) => ({
  east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM,
});
