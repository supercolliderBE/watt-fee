// SPDX-License-Identifier: AGPL-3.0-or-later
import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, type Group, InstancedMesh, MeshLambertMaterial, Object3D } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { RoadPost } from "../world/roadside.ts";
import { lampLit } from "./lamps.ts";
import type { RoadStyle } from "./road-style.ts";
import { shiny } from "./shine.ts";
import { weathered } from "./weathered.ts";

const [WHITE, BLACK, METAL, ORANGE, FOOT_M] = [0xe9ebe8, 0x1b1d1f, 0x8d9498, 0xe0541c, 0.5];

/** A post at 0 that looks at who comes along x, with the road at its left. */
function postShape({ kind, hasBand }: NonNullable<RoadStyle["posts"]>, reflector: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (color: number, shape: BufferGeometry) => {
    const { r, g, b } = new Color(color);
    const made = shape.index ? shape.toNonIndexed() : shape;
    made.setAttribute("color", new Float32BufferAttribute(Array.from({ length: made.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
    parts.push(made);
  };
  /** A box whose top and bottom slope down to the road: its left side is lower by `slopeM`. */
  const sloped = (thickM: number, lowM: number, highM: number, wideM: number, slopeM: number, isFootLevel = false) => {
    const box = new BoxGeometry(thickM, highM - lowM, wideM).translate(0, (lowM + highM) / 2, 0);
    const places = box.getAttribute("position");
    for (let i = 0; i < places.count; i++) if (places.getZ(i) < 0 && !(isFootLevel && places.getY(i) < (lowM + highM) / 2)) places.setY(i, places.getY(i) - slopeM);
    box.computeVertexNormals();
    return box;
  };
  const front = (thickM: number, lowM: number, highM: number, wideM: number) => add(reflector, new BoxGeometry(thickM, highM - lowM, wideM).translate(0, (lowM + highM) / 2, 0));
  if (kind === "flat") {
    add(WHITE, sloped(0.06, -FOOT_M, 1.02, 0.13, 0.06, true));
    if (hasBand) add(BLACK, sloped(0.066, 0.68, 0.93, 0.136, 0.06));
    front(0.072, 0.7, 0.86, 0.05);
  } else if (kind === "round") {
    add(WHITE, new CylinderGeometry(0.05, 0.05, 0.95 + FOOT_M, 10).translate(0, (0.95 - FOOT_M) / 2, 0));
    add(reflector, new CylinderGeometry(0.053, 0.053, 0.1, 10).translate(0, 0.8, 0));
  } else if (kind === "metal") {
    add(METAL, new BoxGeometry(0.03, 1.15 + FOOT_M, 0.07).translate(0, (1.15 - FOOT_M) / 2, 0));
    add(reflector, new CylinderGeometry(0.045, 0.045, 0.045, 12).rotateZ(Math.PI / 2).translate(0, 1.07, 0));
  } else {
    add(ORANGE, new CylinderGeometry(0.018, 0.03, 2.1 + FOOT_M, 8).translate(0, (2.1 - FOOT_M) / 2, 0));
    for (const upM of [1.55, 1.85]) add(reflector, new CylinderGeometry(0.025, 0.026, 0.09, 8).translate(0, upM, 0));
  }
  return mergeGeometries(parts.map((part) => part.deleteAttribute("uv")));
}

/** The posts beside the whole road. */
export class RoadPosts {
  private shapes: { near: BufferGeometry; far: BufferGeometry } | undefined;
  private material = shiny(lampLit(weathered(new MeshLambertMaterial({ vertexColors: true }))), "rough = 0.4;");

  constructor({ posts }: RoadStyle) {
    if (posts) this.shapes = { near: postShape(posts, posts.near), far: postShape(posts, posts.far) };
  }

  addTo(group: Group, posts: readonly RoadPost[]): void {
    if (!this.shapes) return;
    const place = new Object3D();
    for (const isNear of [true, false]) {
      const here = posts.filter((post) => post.isNear === isNear);
      if (here.length === 0) continue;
      const mesh = new InstancedMesh(isNear ? this.shapes.near : this.shapes.far, this.material, here.length);
      mesh.userData["isShared"] = true;
      mesh.castShadow = mesh.receiveShadow = true;
      here.forEach(({ east, north, height, turn, side }, i) => {
        place.position.set(east, height, -north);
        // On the left of the road, the other way round: then the road is at its left again.
        place.rotation.y = turn + (side < 0 ? Math.PI : 0);
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
}
