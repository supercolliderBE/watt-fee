// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, FogExp2, HemisphereLight, Mesh, PerspectiveCamera, Scene, Vector3,
  type Material, type WebGLRenderer,
} from "three";
import type { Land } from "../world/land.ts";
import { landColor, landKind } from "./land-color.ts";

const SEEN_M = 40_000;
const LARGEST_M = 25_600;
const SMALLEST_M = 1600;
const CELLS = 48; // each way in a square
const FINER_WITHIN = 1.2; // times its size: closer squares are divided into four
const LOOK_AGAIN_M = 40;
const MAKE_MS = 2; // for each picture
const MOST_KEPT = 500;
const LOOKS = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]] as const;

const ACROSS = CELLS + 3; // points in a square, with one more on each side

interface Square { mesh: Mesh; isUsed: boolean }

/**
 * Real hills and mountains, from where the landscape around the rider ends to the horizon. It is made of squares
 * that are larger, with less detail, the further away they are. Drawn behind the landscape, with its own camera.
 */
export class FarLand {
  /** Also for the smoke of a volcano. */
  readonly scene = new Scene();
  private camera = new PerspectiveCamera();
  private land: Land;
  private material: Material;
  private squares = new Map<string, Square>();
  private looked: { x: number; z: number } | undefined;
  private isComplete = false;
  /** The square that is being made. */
  private making: Generator<void, void> | undefined;
  /** All squares are divided into triangles in the same way. */
  private triangles = trianglesOf(1);
  // The same light as in the landscape, but without shadows.
  private sun: DirectionalLight;
  private sky: HemisphereLight;
  private light = new DirectionalLight();
  private around = new HemisphereLight();

  /** The lights and the fog may change later. */
  constructor(land: Land, material: Material, sun: DirectionalLight, sky: HemisphereLight, fog: FogExp2) {
    this.land = land;
    this.material = material;
    this.scene.fog = fog;
    this.sun = sun;
    this.sky = sky;
    this.scene.add(this.light, this.around);
  }

  /** Uses one in `step` of the points, in both directions. Also possible during a ride. */
  setStep(step: number): void {
    this.triangles = trianglesOf(step);
    for (const { mesh } of this.squares.values()) mesh.geometry.setIndex(this.triangles);
  }

  /** `fromM` is how far the landscape around the rider goes, in every direction. */
  draw(renderer: WebGLRenderer, view: PerspectiveCamera, fromM: number, lightFrom: Vector3): void {
    this.light.color.copy(this.sun.color);
    this.light.intensity = this.sun.intensity;
    this.light.position.copy(lightFrom);
    this.around.color.copy(this.sky.color);
    this.around.groundColor.copy(this.sky.groundColor);
    this.around.intensity = this.sky.intensity;
    const { x, z } = view.position;
    const hasMoved = !this.looked || Math.hypot(x - this.looked.x, z - this.looked.z) > LOOK_AGAIN_M;
    if (this.making || hasMoved || !this.isComplete) {
      // At the start everything is made at once, and later a few rows of a square for each picture.
      const isStart = this.squares.size === 0;
      const until = performance.now() + MAKE_MS;
      do {
        if (!this.making) {
          this.isComplete = this.choose(x, -z);
          this.looked = { x, z };
        }
        if (this.making?.next().done) this.making = undefined;
      } while (isStart ? !this.isComplete : this.making && performance.now() < until);
    }
    const { camera } = this;
    camera.position.copy(view.position);
    camera.quaternion.copy(view.quaternion);
    camera.fov = view.fov;
    camera.aspect = view.aspect;
    // In the corners of the picture, things straight ahead are closer than they are away.
    const up = Math.tan((view.fov * Math.PI) / 360);
    camera.near = (0.95 * fromM) / Math.hypot(1, up, up * view.aspect);
    camera.far = SEEN_M * 1.5;
    camera.updateProjectionMatrix();
    renderer.render(this.scene, camera);
  }

  /** Decides which squares to draw, and starts to make the most important one that is missing. Returns true if none is. */
  private choose(east: number, north: number): boolean {
    for (const square of this.squares.values()) square.mesh.visible = square.isUsed = false;
    const missing: [size: number, column: number, row: number][] = [];
    const awayFrom = (size: number, column: number, row: number) => {
      const outside = (low: number, at: number) => Math.max(0, low - at, at - low - size);
      return Math.hypot(outside(column * size, east), outside(row * size, north));
    };
    /** Whether a square is ready to be drawn. */
    const use = (size: number, column: number, row: number): boolean => {
      const square = this.squares.get(`${size} ${column} ${row}`);
      if (square) square.isUsed = true;
      else missing.push([size, column, row]);
      return square !== undefined;
    };
    const show = (size: number, column: number, row: number): void => {
      if (size > SMALLEST_M && awayFrom(size, column, row) < FINER_WITHIN * size) {
        const parts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([c, r]) => [size / 2, column * 2 + c!, row * 2 + r!] as const);
        // Until all four are ready, the large one stays.
        if (parts.map((part) => use(...part)).every(Boolean)) return parts.forEach((part) => show(...part));
      }
      this.squares.get(`${size} ${column} ${row}`)!.mesh.visible = true;
    };
    const reach = Math.ceil(SEEN_M / LARGEST_M);
    const [middleColumn, middleRow] = [Math.floor(east / LARGEST_M), Math.floor(north / LARGEST_M)];
    for (let column = middleColumn - reach; column <= middleColumn + reach; column++) {
      for (let row = middleRow - reach; row <= middleRow + reach; row++) {
        if (awayFrom(LARGEST_M, column, row) < SEEN_M && use(LARGEST_M, column, row)) show(LARGEST_M, column, row);
      }
    }
    if (missing.length > 0) this.making = this.make(...missing.reduce((a, b) => (awayFrom(...b) < awayFrom(...a) ? b : a)));
    if (this.squares.size > MOST_KEPT) {
      for (const [key, { mesh, isUsed }] of this.squares) {
        if (isUsed) continue;
        this.scene.remove(mesh);
        mesh.geometry.setIndex(null); // the other squares still use it
        mesh.geometry.dispose();
        this.squares.delete(key);
      }
    }
    return missing.length === 0;
  }

  private *make(size: number, column: number, row: number): Generator<void, void> {
    const { land } = this;
    const cellM = size / CELLS;
    const [east, north] = [column * size, row * size];
    const heights = new Float32Array(ACROSS ** 2);
    for (let r = 0; r < ACROSS; r++) {
      yield;
      for (let c = 0; c < ACROSS; c++) heights[r * ACROSS + c] = land.farHeightAt(east + (c - 1) * cellM, north + (r - 1) * cellM);
    }
    const [positions, normals, colors, water]: [number[], number[], number[], number[]] = [[], [], [], []];
    const color = new Color();
    const inside = (i: number) => Math.min(CELLS + 1, Math.max(1, i));
    for (let r = 0; r < ACROSS; r++) {
      yield;
      for (let c = 0; c < ACROSS; c++) {
        // The outer places hang down from the edge, and close the gap to a neighbour with less detail.
        const [cc, rr] = [inside(c), inside(r)];
        const at = rr * ACROSS + cc;
        positions.push((cc - 1) * cellM, heights[at]! - (cc === c && rr === r ? 0 : cellM), -(rr - 1) * cellM);
        const [x, z] = [heights[at - 1]! - heights[at + 1]!, heights[at + ACROSS]! - heights[at - ACROSS]!];
        const length = Math.hypot(x, 2 * cellM, z);
        normals.push(x / length, (2 * cellM) / length, z / length);
        // Large cells often have more than one cover, so look at a few places in each.
        const mixed = new Color(0, 0, 0);
        let wet = 0;
        for (const [a, b] of land.ground ? LOOKS : []) {
          const [e, n] = [east + (cc - 1 + a) * cellM, north + (rr - 1 + b) * cellM];
          const cover = land.ground?.coverAt(e, n);
          wet += landKind(land, cover, e, n, heights[at]!, (2 * cellM) / length, cellM) / LOOKS.length;
          mixed.add(landColor(land, cover, e, n, heights[at]!, (2 * cellM) / length, color).multiplyScalar(1 / LOOKS.length));
        }
        water.push(wet);
        colors.push(...mixed.toArray());
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setAttribute("water", new Float32BufferAttribute(water, 1));
    geometry.setIndex(this.triangles);
    const mesh = new Mesh(geometry, this.material);
    mesh.position.set(east, 0, -north);
    mesh.visible = false;
    this.scene.add(mesh);
    this.squares.set(`${size} ${column} ${row}`, { mesh, isUsed: true });
  }
}

/** `step` must divide the cells of a square. The edge that hangs down always stays. */
function trianglesOf(step: number): BufferAttribute {
  const lines = [0, ...Array.from({ length: CELLS / step + 1 }, (_, i) => 1 + i * step), ACROSS - 1];
  const indices = lines.slice(1).flatMap((r1, i) => lines.slice(1).flatMap((c1, j) => {
    const [r0, c0] = [lines[i]! * ACROSS, lines[j]!];
    return [r0 + c0, r0 + c1, r1 * ACROSS + c0, r0 + c1, r1 * ACROSS + c1, r1 * ACROSS + c0];
  }));
  return new BufferAttribute(new Uint16Array(indices), 1);
}
