// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, IcosahedronGeometry,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera, Scene, SphereGeometry, Vector3,
  type WebGLRenderer,
} from "three";

/** The colour of the air far away. Land fades into it, and the sky starts with it. */
export const HAZE = 0xd3e2ea;
/** From the ground towards the sun, which stands in the south-west. */
export const SUN_DIRECTION = new Vector3(-1, 1, 0.8).normalize();

const [HIGH, MIDDLE, WARM] = [new Color(0x3f86cf), new Color(0x93c3e8), new Color(0xfff1d2)];
const CLOUDS = 26;
const DRIFT = 0.0015; // radians a second

/**
 * Sky, clouds and far mountains. They are drawn first and behind everything, around a camera that
 * turns but never moves, so they look too far away to reach.
 */
export class Sky {
  private scene = new Scene();
  private camera = new PerspectiveCamera(60, 1, 0.1, 20);
  private clouds = clouds();

  /** Without `hasMountains`, only sky and clouds: the real mountains are drawn over it. */
  constructor(hasMountains: boolean) {
    const sun = new DirectionalLight(0xfff0d8, 1.8);
    sun.position.copy(SUN_DIRECTION);
    this.scene.add(sun, new HemisphereLight(0xffffff, 0xa9bccd, 2.2));
    this.scene.add(dome(), this.clouds);
    if (hasMountains) this.scene.add(mountains(9, 0.1, 0xa9c0d3, 1), mountains(8, 0.055, 0x86a5b0, 2));
  }

  draw(renderer: WebGLRenderer, view: PerspectiveCamera, elapsedS: number): void {
    this.clouds.rotation.y += DRIFT * elapsedS;
    this.camera.quaternion.copy(view.quaternion);
    // The same view, but its own distances: this sky is only a few metres large.
    this.camera.fov = view.fov;
    this.camera.aspect = view.aspect;
    this.camera.updateProjectionMatrix();
    renderer.render(this.scene, this.camera);
  }
}

/** The inside of a ball: haze at the horizon, blue above, and warmer towards the sun. */
function dome(): Mesh {
  const geometry = new SphereGeometry(10, 48, 64);
  const places = geometry.getAttribute("position");
  const haze = new Color(HAZE);
  const [color, direction] = [new Color(), new Vector3()];
  const colors: number[] = [];
  for (let i = 0; i < places.count; i++) {
    direction.fromBufferAttribute(places, i).normalize();
    const up = Math.max(0, direction.y);
    color.copy(haze).lerp(MIDDLE, Math.min(1, up / 0.18)).lerp(HIGH, Math.min(1, Math.max(0, (up - 0.1) / 0.6)));
    const towardsSun = Math.max(0, direction.dot(SUN_DIRECTION));
    color.lerp(WARM, 0.85 * towardsSun ** 6);
    colors.push(...color.toArray());
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
}

/** A ring of mountains. Their feet disappear in the haze. `height` is a part of the distance. */
function mountains(distance: number, height: number, tint: number, seed: number): Mesh {
  const STEPS = 360;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const [foot, top] = [new Color(HAZE), new Color(tint)];
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * 2 * Math.PI;
    // Whole numbers of waves, so that the ring closes.
    const ridge = 0.45 + 0.25 * Math.sin(angle * 3 + seed) + 0.18 * Math.sin(angle * 7 + seed * 2.3)
      + 0.16 * (1 - 2 * Math.abs(Math.sin(angle * 11 + seed * 1.7))) + 0.07 * (1 - 2 * Math.abs(Math.sin(angle * 29 + seed)));
    const [x, z] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    positions.push(x, -0.02 * distance, z, x, Math.max(0.05, ridge) * height * distance, z);
    colors.push(...foot.toArray(), ...top.toArray());
    if (i < STEPS) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
}

/** Each cloud is a row of flattened balls, larger in the middle. */
function clouds(): Group {
  const PUFFS = 7;
  const puffs = new InstancedMesh(new IcosahedronGeometry(1, 2), new MeshLambertMaterial({ color: 0xffffff }), CLOUDS * PUFFS);
  const place = new Object3D();
  for (let c = 0; c < CLOUDS; c++) {
    const angle = ((c + 0.7 * varied(c)) / CLOUDS) * 2 * Math.PI;
    const up = 0.13 + 0.4 * varied(c + 50) ** 1.5; // low clouds are in view while riding
    const size = 0.16 + 0.22 * varied(c + 100);
    for (let p = 0; p < PUFFS; p++) {
      const along = (p / (PUFFS - 1)) * 2 - 1;
      const puff = size * (0.35 + 0.55 * (1 - along ** 2)) * (0.75 + 0.5 * varied(c * PUFFS + p + 200));
      const turned = angle + along * size * 0.26;
      place.position.set(Math.cos(turned) * 7, up * 7 + puff * 0.35, Math.sin(turned) * 7);
      place.scale.set(puff, puff * 0.6, puff);
      place.updateMatrix();
      puffs.setMatrixAt(c * PUFFS + p, place.matrix);
    }
  }
  return new Group().add(puffs);
}

/** A number from 0 to 1 that looks random, but is always the same for the same `n`. */
const varied = (n: number): number => {
  const value = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};
