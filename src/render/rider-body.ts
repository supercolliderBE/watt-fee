// SPDX-License-Identifier: AGPL-3.0-or-later
import { Bone, BufferAttribute, BufferGeometry, Skeleton, Vector3 } from "three";
import type { Look } from "../core/profile.ts";

// A real body in cycling clothes, for who rides close to the camera. tools/rider.py makes the files with Blender.

const FILES: Record<Look, string> = {
  male: new URL("./rider/male.bin", import.meta.url).href,
  female: new URL("./rider/female.bin", import.meta.url).href,
  neutral: new URL("./rider/neutral.bin", import.meta.url).href,
};
const JOINTS = ["head", "hip0", "knee0", "ankle0", "shoulder0", "elbow0", "wrist0", "hip1", "knee1", "ankle1", "shoulder1", "elbow1", "wrist1"] as const;
export type BodyPart = "skin" | "gloves" | "socks" | "jersey" | "shorts";

export interface RiderBody {
  /** Where the joints are in the position in which the body was made. The left side is 0 and the right side 1. */
  joints: Record<(typeof JOINTS)[number], Vector3>;
  /** What moves each part: names of the bones, in the order that the shapes use. */
  order: string[];
  shapes: Record<BodyPart, BufferGeometry>;
}

interface Header {
  joints: Record<string, [number, number, number]>;
  order: string[];
  parts: Record<BodyPart, { points: number; triangles: number }>;
}

/** Gets one rider. This takes a moment, so it is done before the ride. */
export async function loadRiderBody(look: Look): Promise<RiderBody> {
  const packed = (await fetch(FILES[look])).body!.pipeThrough(new DecompressionStream("gzip"));
  return readRiderBody(await new Response(packed).arrayBuffer());
}

/** A file is: the length of the text, the text (what is in the file), and then the numbers. */
export function readRiderBody(data: ArrayBuffer): RiderBody {
  const textLong = new DataView(data).getUint32(0, true);
  const { joints, order, parts } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, textLong))) as Header;
  let from = 4 + textLong;
  const next = <T extends ArrayLike<number> & { byteLength: number }>(kind: new (data: ArrayBuffer, from: number, count: number) => T, count: number): T => {
    const values = new kind(data, from, count);
    from += values.byteLength + (values.byteLength % 2);
    return values;
  };
  /** In the file, all first numbers are together, then all second ones, and so on. */
  const inRows = <T extends Float32Array | Uint8Array>(values: ArrayLike<number>, made: T, wide: number, factor = 1): T => {
    const count = made.length / wide;
    for (let i = 0; i < count; i++) for (let k = 0; k < wide; k++) made[i * wide + k] = values[k * count + i]! * factor;
    return made;
  };
  const shapes = Object.entries(parts).map(([name, { points, triangles }]) => {
    const shape = new BufferGeometry();
    const add = (to: string, values: Float32Array | Uint8Array, wide: number, isPart = false) => shape.setAttribute(to, new BufferAttribute(values, wide, isPart));
    add("position", inRows(next(Int16Array, points * 3), new Float32Array(points * 3), 3, 2 / 32767), 3);
    add("onShape", inRows(next(Int16Array, points * 3), new Float32Array(points * 3), 3, 2 / 32767), 3);
    shape.setIndex(new BufferAttribute(next(Uint16Array, triangles * 3), 1));
    add("skinIndex", inRows(next(Uint8Array, points * 4), new Uint8Array(points * 4), 4), 4);
    add("skinWeight", inRows(next(Uint8Array, points * 4), new Uint8Array(points * 4), 4), 4, true);
    add("open", next(Uint8Array, points).slice(), 1, true);
    shape.computeVertexNormals();
    joinNormals(shape);
    return [name, shape];
  });
  return {
    joints: Object.fromEntries(JOINTS.map((name) => [name, new Vector3(...joints[name]!)])) as RiderBody["joints"],
    order,
    shapes: Object.fromEntries(shapes) as RiderBody["shapes"],
  };
}

/** Along a seam there are two points at the same place. They get the same direction, or one would see an edge. */
function joinNormals(shape: BufferGeometry): void {
  const [places, normals] = [shape.getAttribute("position")!, shape.getAttribute("normal")!];
  const first = new Map<string, number>();
  const [a, b] = [new Vector3(), new Vector3()];
  for (let i = 0; i < places.count; i++) {
    const place = a.fromBufferAttribute(places, i).toArray().join();
    const twin = first.get(place);
    if (twin === undefined) first.set(place, i);
    else {
      a.fromBufferAttribute(normals, i).add(b.fromBufferAttribute(normals, twin)).normalize();
      for (const point of [i, twin]) normals.setXYZ(point, a.x, a.y, a.z);
    }
  }
}

/** Bones that follow the moving parts of the model. All of them have to be where the body was made when this is called. */
export function skeletonOf(body: RiderBody, parts: Record<string, { add(bone: Bone): unknown }>): Skeleton {
  const bones = body.order.map((name) => {
    const bone = new Bone();
    parts[name]!.add(bone);
    return bone;
  });
  for (const bone of bones) bone.updateWorldMatrix(true, false);
  return new Skeleton(bones);
}
