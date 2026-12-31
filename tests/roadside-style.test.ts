// SPDX-License-Identifier: AGPL-3.0-or-later
import { InstancedMesh, Matrix4, MeshLambertMaterial, Vector3 } from "three";
import { expect, test } from "vitest";
import { fenceModel, fenceStyleOf } from "../src/render/fences.ts";
import { agaveShape, bushShape, flowerShape } from "../src/render/plants.ts";
import { flowersOf } from "../src/render/region-plants.ts";
import { signStyleOf } from "../src/render/signs.ts";
import type { Region } from "../src/world/region.ts";
import { FAMOUS_ROADS } from "../tools/famous-roads.ts";
import { LONGEST_ROUTE_NAME } from "../src/core/route/track.ts";

const REGIONS: Region[] = ["alps", "flanders", "ardennes", "germany", "france", "provence", "italy", "southItaly", "spain", "northSpain", "islands", "england", "scotland", "nordic", "japan", "andes", "cape", "australia", "hawaii", "florida", "newEngland", "rockies", "adobe", "arctic", "antarctic", "elsewhere"];
const material = new MeshLambertMaterial();

test.each(REGIONS)("a fence in %s follows its posts, and stays clear of the road", (region) => {
  const isFlags = region === "arctic" || region === "antarctic"; // higher, and only on every third post
  // It goes up a hill and round a bend, with the road at north 0.
  const posts = [0, 1, 2, 3, 4].map((i) => ({ east: 500 + i * 3, north: 7.6 + 0.1 * i * i, height: 100 + 0.4 * i }));
  const mesh = fenceModel(posts, fenceStyleOf(region), material, material);
  const corners = mesh.geometry.getAttribute("position");
  const seen: Vector3[] = [];
  const count = mesh instanceof InstancedMesh ? mesh.count : 1;
  for (let i = 0; i < count; i++) {
    const matrix = new Matrix4();
    if (mesh instanceof InstancedMesh) mesh.getMatrixAt(i, matrix);
    for (let k = 0; k < corners.count; k++) seen.push(new Vector3().fromBufferAttribute(corners, k).applyMatrix4(matrix));
  }
  for (const { x, y, z } of seen) {
    expect(Number.isFinite(x + y + z)).toBe(true);
    expect(x).toBeGreaterThan(-1.2);
    expect(x).toBeLessThan(13.2);
    expect(-z).toBeGreaterThan(-0.5); // the road is 7.6 m to this side
    expect(-z).toBeLessThan(2.2);
    expect(y - 0.4 * (x / 3)).toBeLessThan(isFlags ? 2 : 1.6);
  }
  expect(Math.max(...seen.map(({ x }) => x))).toBeGreaterThan(isFlags ? 9 : 11.9);
});

test("every region has four flowers that can be drawn", () => {
  for (const region of REGIONS) {
    const flowers = Object.entries(flowersOf(region));
    expect(flowers.map(([kind]) => kind).sort()).toEqual(["bellflower", "buttercup", "daisy", "poppy"]);
    for (const [, flower] of flowers) expect([...flowerShape(flower).getAttribute("position").array].every(Number.isFinite)).toBe(true);
  }
  for (const shape of [agaveShape(true), agaveShape(false), bushShape(true, 1), bushShape(false, 1)]) expect([...shape.getAttribute("position").array].every(Number.isFinite)).toBe(true);
});

test("signs look like those of the country", () => {
  expect(signStyleOf("France")).toMatchObject({ distance: "stone", topWord: "SOMMET", warning: "triangle" });
  expect(signStyleOf("United States")).toMatchObject({ topWord: "SUMMIT", warning: "diamond" });
  expect(signStyleOf("Norway").warning).toBe("yellowTriangle");
  expect(signStyleOf(undefined)).toEqual(signStyleOf("Atlantis"));
});

test("names of famous roads are not too long, and say where Hawaii is", () => {
  const roads = Object.values(FAMOUS_ROADS).flat();
  for (const { name } of roads) expect(name.length).toBeLessThanOrEqual(LONGEST_ROUTE_NAME);
  expect(roads.filter(({ name }) => name.endsWith(", Hawaii")).map(({ id }) => id)).toEqual(["haleakala", "kilauea", "hana"]);
});
