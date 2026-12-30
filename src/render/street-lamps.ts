// SPDX-License-Identifier: AGPL-3.0-or-later
import { AdditiveBlending, BufferGeometry, CylinderGeometry, Group, InstancedMesh, MeshLambertMaterial, MeshPhongMaterial, Object3D, Points, PointsMaterial, QuadraticBezierCurve3, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Place } from "../world/generate.ts";
import { glowPicture, lampLit, STREET_COLOR } from "./lamps.ts";
import { shiny } from "./shine.ts";

const [HIGH_M, ARM_M] = [5.9, 2.1];
const HEAD = new Vector3(ARM_M + 0.2, HIGH_M - 0.02, 0);

/** The street lamps of all villages, which go on and off together. */
export class StreetLamps {
  // The model stands at 0, and its arm points along x.
  private pole = mergeGeometries([
    new CylinderGeometry(0.055, 0.085, HIGH_M - 0.7, 10).translate(0, (HIGH_M - 0.7) / 2 - 0.2, 0),
    new CylinderGeometry(0.12, 0.13, 0.9, 10).translate(0, 0.25, 0),
    new TubeGeometry(new QuadraticBezierCurve3(new Vector3(0, HIGH_M - 0.95, 0), new Vector3(0, HIGH_M + 0.1, 0), new Vector3(ARM_M, HIGH_M + 0.06, 0)), 14, 0.042, 8),
    new SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.42, 0.13, 0.17).translate(HEAD.x, HIGH_M, 0),
  ]);
  private lens = new SphereGeometry(1, 14, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.36, 0.07, 0.14).translate(HEAD.x, HIGH_M, 0);
  private metal = shiny(lampLit(new MeshLambertMaterial({ color: 0x3c4a4c })), "rough = 0.35;");
  private glass = new MeshPhongMaterial({ color: 0xdfe3e0, emissive: STREET_COLOR, emissiveIntensity: 0 });
  private glow = new PointsMaterial({ map: glowPicture(), color: STREET_COLOR, size: 1.9, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });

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
    const [poles, lenses] = [this.pole, this.lens].map((shape, i) => new InstancedMesh(shape.clone(), i ? this.glass : this.metal, lamps.length)) as InstancedMesh[] as [InstancedMesh, InstancedMesh];
    const part = new Object3D();
    const heads = lamps.map(({ east, north, height, turn }, i) => {
      part.position.set(east, height, -north).sub(origin);
      part.rotation.y = turn;
      part.updateMatrix();
      for (const mesh of [poles, lenses]) mesh.setMatrixAt(i, part.matrix);
      return HEAD.clone().applyMatrix4(part.matrix);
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
