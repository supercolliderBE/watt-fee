// SPDX-License-Identifier: AGPL-3.0-or-later
import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, MeshLambertMaterial, MeshPhongMaterial, Object3D, Points, PointsMaterial, QuadraticBezierCurve3, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Place } from "../world/generate.ts";
import type { Region } from "../world/region.ts";
import { glowPicture, lampLit, STREET_COLOR } from "./lamps.ts";
import { shiny } from "./shine.ts";

type LampKind = "modern" | "lantern" | "bell" | "wooden";

/** `lantern`: a glass box on an iron post. `bell`: a shade that hangs from a bent post. `wooden`: the pole of a power line, with a lamp on it. */
const LAMPS: Partial<Record<Region, LampKind>> = {
  france: "lantern", provence: "lantern", italy: "lantern", southItaly: "lantern", spain: "lantern", northSpain: "lantern", islands: "lantern", andes: "lantern", cape: "lantern",
  alps: "bell", flanders: "bell", ardennes: "bell", england: "bell", scotland: "bell",
  hawaii: "wooden", florida: "wooden", newEngland: "wooden", rockies: "wooden", adobe: "wooden", australia: "wooden", nordic: "wooden", arctic: "wooden", antarctic: "wooden",
};

const [METAL, IRON, WOOD] = [0x3c4a4c, 0x24302c, 0x7a6550];

/** Everything stands at 0, and an arm points along x. `head` is where the light comes from. */
function lampOf(kind: LampKind): { pole: BufferGeometry; lens: BufferGeometry; head: Vector3 } {
  const parts: BufferGeometry[] = [];
  const add = (color: number, ...shapes: BufferGeometry[]) => {
    const { r, g, b } = new Color(color);
    for (const shape of shapes) {
      shape.setAttribute("color", new Float32BufferAttribute(Array.from({ length: shape.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
      parts.push(shape);
    }
  };
  const post = (low: number, high: number, topM: number) => new CylinderGeometry(high, low, topM + 0.4, 10).translate(0, topM / 2 - 0.2, 0);
  const arm = (from: Vector3, over: Vector3, to: Vector3) => new TubeGeometry(new QuadraticBezierCurve3(from, over, to), 14, 0.042, 8);
  /** Half a ball: the cap of a lamp, or the glass below it. */
  const half = (isCap: boolean, long: number, high: number, wide: number) => new SphereGeometry(1, 14, 6, 0, Math.PI * 2, isCap ? 0 : Math.PI / 2, Math.PI / 2).scale(long, high, wide);
  let lens: BufferGeometry;
  let head: Vector3;
  if (kind === "lantern") {
    head = new Vector3(0, 4.1, 0);
    add(IRON, post(0.075, 0.05, 3.75), new CylinderGeometry(0.11, 0.17, 0.8, 8).translate(0, 0.2, 0), new CylinderGeometry(0.13, 0.07, 0.12, 8).translate(0, 3.78, 0),
      new CylinderGeometry(0.05, 0.34, 0.24, 4).rotateY(Math.PI / 4).translate(0, 4.44, 0), new SphereGeometry(0.05, 8, 6).translate(0, 4.6, 0));
    for (const angle of [0, 1, 2, 3].map((side) => ((side + 0.5) * Math.PI) / 2)) {
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      add(IRON, new TubeGeometry(new QuadraticBezierCurve3(new Vector3(0.16 * x, 3.84, 0.16 * z), new Vector3(0.21 * x, 4.08, 0.21 * z), new Vector3(0.27 * x, 4.33, 0.27 * z)), 1, 0.016, 4));
    }
    lens = new CylinderGeometry(0.25, 0.15, 0.48, 4).rotateY(Math.PI / 4).translate(0, 4.09, 0);
  } else if (kind === "bell") {
    head = new Vector3(1.15, 4.42, 0);
    add(IRON, post(0.075, 0.05, 4.2), new CylinderGeometry(0.1, 0.14, 0.8, 10).translate(0, 0.2, 0), arm(new Vector3(0, 3.95, 0), new Vector3(0.05, 5.75, 0), new Vector3(1.15, 4.75, 0)),
      half(true, 0.36, 0.3, 0.36).translate(1.15, 4.45, 0), new CylinderGeometry(0.06, 0.09, 0.16, 8).translate(1.15, 4.76, 0));
    lens = half(false, 0.27, 0.13, 0.27).translate(1.15, 4.45, 0);
  } else {
    head = new Vector3(2.3, 5.88, 0);
    if (kind === "wooden") {
      add(WOOD, post(0.16, 0.11, 8.2), new BoxGeometry(0.1, 0.12, 2).translate(0, 7.6, 0));
      for (const z of [-0.85, -0.3, 0.3, 0.85]) add(0xb8c4c2, new CylinderGeometry(0.045, 0.06, 0.16, 6).translate(0, 7.74, z));
    } else add(METAL, post(0.085, 0.055, 5), new CylinderGeometry(0.12, 0.13, 0.9, 10).translate(0, 0.25, 0));
    add(METAL, arm(new Vector3(0, 4.95, 0), new Vector3(0, 6, 0), new Vector3(2.1, 5.96, 0)), half(true, 0.42, 0.13, 0.17).translate(head.x, 5.9, 0));
    lens = half(false, 0.36, 0.07, 0.14).translate(head.x, 5.9, 0);
  }
  return { pole: mergeGeometries(parts), lens, head };
}

/** The street lamps of all villages, which go on and off together. */
export class StreetLamps {
  private shape: ReturnType<typeof lampOf>;
  private metal = shiny(lampLit(new MeshLambertMaterial({ vertexColors: true })), "rough = 0.35;");
  private glass = new MeshPhongMaterial({ color: 0xdfe3e0, emissive: STREET_COLOR, emissiveIntensity: 0 });
  private glow = new PointsMaterial({ map: glowPicture(), color: STREET_COLOR, size: 1.9, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });

  constructor(region: Region) {
    this.shape = lampOf(LAMPS[region] ?? "modern");
  }

  /** `on` goes from 0 to 1. */
  light(on: number): void {
    this.glass.emissiveIntensity = 4 * on;
    this.glow.opacity = 0.8 * on;
  }

  /** Puts lamps in the group. Returns where their light comes from. */
  addTo(group: Group, lamps: readonly Place[]): Vector3[] {
    const [first] = lamps;
    if (!first) return [];
    const origin = new Vector3(first.east, first.height, -first.north);
    const [poles, lenses] = [this.shape.pole, this.shape.lens].map((shape, i) => new InstancedMesh(shape.clone(), i ? this.glass : this.metal, lamps.length)) as InstancedMesh[] as [InstancedMesh, InstancedMesh];
    const part = new Object3D();
    const heads = lamps.map(({ east, north, height, turn }, i) => {
      part.position.set(east, height, -north).sub(origin);
      part.rotation.y = turn;
      part.updateMatrix();
      for (const mesh of [poles, lenses]) mesh.setMatrixAt(i, part.matrix);
      return this.shape.head.clone().applyMatrix4(part.matrix);
    });
    const glows = new Points(new BufferGeometry().setFromPoints(heads.map((head) => head.clone().setY(head.y - 0.1))), this.glow);
    poles.castShadow = poles.receiveShadow = true;
    for (const thing of [poles, lenses, glows]) {
      thing.position.copy(origin);
      group.add(thing);
    }
    return heads.map((head) => head.add(origin));
  }
}
