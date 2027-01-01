// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { SkinnedMesh, Vector3 } from "three";
import { expect, test } from "vitest";
import { LOOKS, type Look } from "../src/core/profile.ts";
import { readRiderBody } from "../src/render/rider-body.ts";
import { RiderModel } from "../src/render/rider-model.ts";

const bodyOf = (look: Look) => {
  const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync(new URL(`../src/render/rider/${look}.bin`, import.meta.url)));
  return readRiderBody((buffer as ArrayBuffer).slice(byteOffset, byteOffset + byteLength));
};

test.each(LOOKS)("the %s body is complete", (look) => {
  const { shapes, order } = bodyOf(look);
  expect(Object.keys(shapes).sort()).toEqual(["gloves", "jersey", "shorts", "skin", "socks"]);
  for (const shape of Object.values(shapes)) {
    const [places, owners, shares] = ["position", "skinIndex", "skinWeight"].map((name) => shape.getAttribute(name)!);
    expect(Math.max(...Array.from(shape.getIndex()!.array))).toBeLessThan(places!.count);
    expect(Math.max(...Array.from(owners!.array))).toBeLessThan(order.length);
    for (let i = 0; i < shares!.count; i++) expect([0, 1, 2, 3].reduce((sum, k) => sum + shares!.array[4 * i + k]!, 0)).toBe(255);
  }
});

test.each(LOOKS)("the %s body keeps its feet on the pedals and its hands on the bars", (look) => {
  const rider = new RiderModel(400, look, bodyOf(look));
  const skinned = rider.group.children.filter((part) => part instanceof SkinnedMesh);
  const gloves = skinned[1]!;
  const sock = skinned[2]!;
  /** How close a part of the body comes to a place. */
  const away = (part: SkinnedMesh, place: Vector3) => {
    const point = new Vector3();
    let least = Infinity;
    for (let i = 0; i < part.geometry.getAttribute("position").count; i++) least = Math.min(least, part.getVertexPosition(i, point).distanceTo(place));
    return least;
  };
  for (let i = 0; i < 300; i++) {
    rider.move({ turnedM: i / 10, speedMps: 8, powerW: 200, cadenceRpm: 85, gradientPercent: 0, bend: 0 }, 0.02);
    if (i < 200 || i % 9) continue;
    rider.group.scale.setScalar(1);
    rider.group.updateMatrixWorld(true);
    for (const side of [-1, 1]) expect(away(gloves, new Vector3(0.52, 0.965, side * 0.2))).toBeLessThan(0.04);
    for (const { foot } of rider["legs"]) expect(away(sock, foot.localToWorld(new Vector3(-0.115, 0.1, 0)))).toBeLessThan(0.06);
  }
});

test("the arms of the simple rider reach the hands on both sides", () => {
  const rider = new RiderModel(400);
  rider.move({ turnedM: 0, speedMps: 8, powerW: 200, cadenceRpm: 85, gradientPercent: 0, bend: 0 }, 5);
  rider.group.updateMatrixWorld(true);
  for (const { lower, hand } of rider["arms"]) expect(lower.localToWorld(new Vector3(0, 0.25, 0)).distanceTo(hand.position)).toBeLessThan(0.06);
});
