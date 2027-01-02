// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3, type Material } from "three";
import type { World } from "../world/generate.ts";
import { CELL_M } from "../world/land.ts";
import { onPitch, type Pitch } from "../world/pitches.ts";
import { alongLand, type Flat } from "../world/shapes.ts";
import { Faces } from "./faces.ts";
import { lampLit } from "./lamps.ts";
import { extend, SPOTS } from "./shading.ts";
import { weathered } from "./weathered.ts";

const KINDS: Pitch["kind"][] = ["football", "tennis", "court"];
const GRASS = new Color(0x6f9a45);
const HARD = [0x9c5a41, 0x4c7a5b, 0x46698c].map((color) => new Color(color)); // clay, green and blue
const WHITE = new Color(0xf0f0ec);
const ABOVE_LAND_M = 0.04;
const MARGIN_M = 2.5; // of grass around the lines
const GOAL = { wideM: 7.32, highM: 2.44, postM: 0.12 };

/** The sports fields of one stretch, lying on the land, with goals. */
export function pitchMeshes({ pitches, land }: World, stretch: number, origin: Flat, ground: Material, painted: Material): Mesh[] {
  const here = pitches.get(stretch);
  if (!here) return [];
  const [positions, normals, colors, places, sizes]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  const faces = new Faces();
  let hasGoals = false;
  for (const pitch of here) {
    const [x, y] = [pitch.longM / 2, pitch.wideM / 2];
    const color = pitch.kind === "football" ? GRASS : HARD[Math.abs(Math.round(pitch.east + pitch.north)) % HARD.length]!;
    const [cos, sin] = [Math.cos(pitch.heading), Math.sin(pitch.heading)];
    const corners = ([[-x, -y], [x, -y], [x, y], [-x, y]] as const).map(([along, left]) => onPitch(pitch, along, left)) as [Flat, Flat, Flat, Flat];
    for (const triangle of [[corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]] as const) {
      for (const part of alongLand([...triangle], CELL_M)) {
        for (let k = 2; k < part.length; k++) {
          for (const { east, north } of [part[0]!, part[k - 1]!, part[k]!]) {
            const [dx, dy] = [land.heightAt(east - CELL_M, north) - land.heightAt(east + CELL_M, north), land.heightAt(east, north - CELL_M) - land.heightAt(east, north + CELL_M)];
            const size = Math.hypot(dx, 2 * CELL_M, dy);
            positions.push(east - origin.east, land.heightAt(east, north) + ABOVE_LAND_M, origin.north - north);
            normals.push(dx / size, (2 * CELL_M) / size, -dy / size);
            colors.push(color.r, color.g, color.b);
            places.push((east - pitch.east) * cos + (north - pitch.north) * sin, (north - pitch.north) * cos - (east - pitch.east) * sin);
            sizes.push(x, y, KINDS.indexOf(pitch.kind));
          }
        }
      }
    }
    if (pitch.kind !== "football") continue;
    hasGoals = true;
    for (const end of [-1, 1]) {
      const at = (left: number, upM: number) => {
        const { east, north } = onPitch(pitch, end * (x - MARGIN_M), left);
        return new Vector3(east - origin.east, land.heightAt(east, north) + upM, origin.north - north);
      };
      const half = GOAL.postM / 2;
      for (const side of [-1, 1]) {
        const { x: postX, y: postY, z: postZ } = at((side * GOAL.wideM) / 2, -0.2);
        faces.box(postX, postY, postZ, GOAL.postM, GOAL.highM + 0.2, GOAL.postM, WHITE);
      }
      // The bar between them, seen from both sides and from above.
      const [a, b] = [-GOAL.wideM / 2, GOAL.wideM / 2];
      const [low, high] = [GOAL.highM - half, GOAL.highM + half];
      faces.face([at(a, low), at(b, low), at(b, high), at(a, high)], WHITE);
      faces.face([at(b, low), at(a, low), at(a, high), at(b, high)], WHITE);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, values, count] of [["position", positions, 3], ["normal", normals, 3], ["color", colors, 3], ["pitch", places, 2], ["pitchSize", sizes, 3]] as const) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, count));
  }
  const meshes = [new Mesh(geometry, ground)];
  meshes[0]!.receiveShadow = true;
  if (hasGoals) meshes.push(new Mesh(faces.build(), painted));
  for (const mesh of meshes) mesh.position.set(origin.east, 0, -origin.north);
  return meshes;
}

/** Mown grass in stripes or a hard floor, with the lines of the sport. Needs the attributes `pitch`: metres from the middle, and `pitchSize`: half its size, and its kind. */
export function pitchMaterial(): MeshLambertMaterial {
  return lampLit(weathered(extend(new MeshLambertMaterial({ vertexColors: true }), {}, {
    common: "attribute vec2 pitch;\nattribute vec3 pitchSize;\nvarying vec2 vPitch;\nvarying vec3 vPitchSize;",
    begin_vertex: "vPitch = pitch;\nvPitchSize = pitchSize;",
  }, {
    common: `varying vec2 vPitch;\nvarying vec3 vPitchSize;\n${SPOTS}
      float lineWide;
      float lineAt(float awayM) { return 1.0 - smoothstep(0.05, 0.05 + lineWide, abs(awayM)); }
      // The edge of a rectangle around a place.
      float boxAt(vec2 p, vec2 middle, vec2 size) { vec2 d = abs(p - middle) - size; return lineAt(max(d.x, d.y)); }`,
    color_fragment: `
      vec2 p = abs(vPitch);
      lineWide = max(0.03, 1.2 * length(fwidth(vPitch)));
      float lines = 0.0;
      if (vPitchSize.z < 0.5) {
        vec2 field = vPitchSize.xy - ${MARGIN_M.toFixed(1)};
        diffuseColor.rgb *= 1.0 + 0.09 * smoothstep(-0.05, 0.05, sin(vPitch.x * 0.571)) + 0.1 * spots(vPitch / 9.0) + 0.06 * spots(vPitch / 1.3);
        lines = max(boxAt(p, vec2(0.0), field), p.y < field.y ? max(lineAt(p.x), lineAt(length(p) - 9.15)) : 0.0);
        if (p.x < field.x) lines = max(lines, max(boxAt(p, vec2(field.x, 0.0), vec2(16.5, 20.16)), boxAt(p, vec2(field.x, 0.0), vec2(5.5, 9.16))));
        lines *= 0.8;
      } else {
        diffuseColor.rgb *= 1.0 + 0.08 * spots(vPitch / 5.0) + 0.05 * spots(vPitch / 0.7);
        if (vPitchSize.z < 1.5) {
          vec2 field = vec2(11.885, 5.485);
          diffuseColor.rgb *= p.x < field.x && p.y < field.y ? 1.12 : 0.9;
          lines = boxAt(p, vec2(0.0), field);
          if (p.x < field.x) lines = max(lines, lineAt(p.y - 4.115));
          if (p.y < 4.115) lines = max(lines, max(lineAt(p.x - 6.4), p.x < 6.4 ? lineAt(p.y) : 0.0));
        } else {
          lines = max(boxAt(p, vec2(0.0), vPitchSize.xy - 1.0), p.y < vPitchSize.y - 1.0 ? max(lineAt(p.x), lineAt(length(p) - 1.8)) : 0.0);
        }
      }
      // Far away, a line is thinner than a dot of the screen.
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), lines * min(1.0, 0.16 / lineWide));`,
  })));
}
