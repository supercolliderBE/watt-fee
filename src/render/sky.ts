// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  AdditiveBlending, BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, IcosahedronGeometry,
  InstancedMesh, Matrix3, Mesh, MeshLambertMaterial, Object3D, PerspectiveCamera, Points, Scene, ShaderMaterial, SphereGeometry, Vector3,
  type WebGLRenderer,
} from "three";
import { DAY_HAZE, type Daylight } from "./daylight.ts";
import { randomNumbers, SPOT_UNIFORMS, SPOTS } from "./shading.ts";

const CLOUDS = 26;
const DRIFT = 0.0015; // radians a second
const STARS = 5000;
/** The stars turn around this, as around the North Star. */
const POLE = new Vector3(0, 0.8, -0.6);

/**
 * Sky, stars, clouds and far mountains. They are drawn first and behind everything, around a camera that
 * turns but never moves, so they look too far away to reach.
 */
export class Sky {
  private scene = new Scene();
  private camera = new PerspectiveCamera(60, 1, 0.1, 20);
  private puffs = new MeshLambertMaterial({ color: 0xffffff, transparent: true });
  private clouds = clouds(this.puffs);
  private sun = new DirectionalLight();
  private around = new HemisphereLight();
  private dome = domeMaterial();
  private starry = starMaterial();
  private stars = stars(this.starry);
  private ridges: { material: ShaderMaterial; tint: Color }[] = [];
  private time = 0;

  /** Without `hasMountains`, only sky and clouds: the real mountains are drawn over it. */
  constructor(hasMountains: boolean) {
    this.scene.add(this.sun, this.around, new Mesh(new SphereGeometry(10, 32, 24), this.dome), this.stars, this.clouds);
    if (!hasMountains) return;
    for (const [distance, height, tint, seed] of [[9, 0.1, 0xa9c0d3, 1], [8, 0.055, 0x86a5b0, 2]] as const) {
      const material = ridgeMaterial();
      this.scene.add(mountains(distance, height, material, seed));
      this.ridges.push({ material, tint: new Color(tint) });
    }
  }

  /** `turn` is how far the stars went round, in radians. */
  draw(renderer: WebGLRenderer, view: PerspectiveCamera, light: Daylight, turn: number, elapsedS: number): void {
    this.time += elapsedS;
    // Below a grey sky there are no separate clouds.
    this.puffs.opacity = 1 - Math.min(1, 1.3 * light.clouds);
    this.clouds.visible = this.puffs.opacity > 0;
    this.clouds.rotation.y += DRIFT * elapsedS;
    this.sun.position.copy(light.from);
    this.sun.color.copy(light.light);
    this.sun.intensity = light.lightPower * 0.6;
    // From below, clouds have the colour of the air far away.
    this.around.color.copy(light.above).lerp(WHITE, 0.4 * (1 - light.night));
    this.around.groundColor.copy(light.haze).multiplyScalar(0.85);
    this.around.intensity = light.aroundPower * 1.45;
    const { uniforms } = this.dome;
    for (const name of ["haze", "middle", "high", "glow", "sun", "moon"] as const) uniforms[name]!.value.copy(light[name]);
    uniforms.glowPower!.value = light.glowPower;
    uniforms.night!.value = light.night;
    uniforms.clouds!.value = light.clouds;
    uniforms.hasLens!.value = renderer.getRenderTarget() !== null;
    this.stars.visible = light.night > 0.01;
    this.stars.quaternion.setFromAxisAngle(POLE, turn);
    this.stars.updateMatrix();
    uniforms.starry!.value.setFromMatrix4(this.stars.matrix).invert();
    Object.assign(this.starry.uniforms.night!, { value: light.night });
    Object.assign(this.starry.uniforms.time!, { value: this.time });
    Object.assign(this.starry.uniforms.pixels!, { value: renderer.getPixelRatio() });
    for (const { material, tint } of this.ridges) {
      material.uniforms.foot!.value.copy(light.haze);
      const { r, g, b } = light.haze;
      material.uniforms.top!.value.setRGB((tint.r * r) / DAY_HAZE.r, (tint.g * g) / DAY_HAZE.g, (tint.b * b) / DAY_HAZE.b);
    }
    this.camera.quaternion.copy(view.quaternion);
    // The same view, but its own distances: this sky is only a few metres large.
    this.camera.fov = view.fov;
    this.camera.aspect = view.aspect;
    this.camera.updateProjectionMatrix();
    renderer.render(this.scene, this.camera);
  }
}

const WHITE = new Color(0xffffff);

/** The inside of a ball: haze at the horizon, darker above, and warmer towards the sun. With the sun itself, the moon and the Milky Way. */
function domeMaterial(): ShaderMaterial {
  const color = () => ({ value: new Color() });
  return new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { haze: color(), middle: color(), high: color(), glow: color(), sun: { value: new Vector3() }, moon: { value: new Vector3() }, glowPower: { value: 0 }, night: { value: 0 }, clouds: { value: 0 }, starry: { value: new Matrix3() }, hasLens: { value: false }, ...SPOT_UNIFORMS },
    vertexShader: "varying vec3 vTo; void main() { vTo = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 haze, middle, high, glow, sun, moon;
      uniform float glowPower, night, clouds;
      uniform mat3 starry;
      uniform bool hasLens;
      varying vec3 vTo;
      ${SPOTS}
      void main() {
        vec3 to = normalize(vTo);
        float up = max(0.0, to.y);
        vec3 color = mix(mix(haze, middle, min(1.0, up / 0.18)), high, clamp((up - 0.1) / 0.6, 0.0, 1.0));
        float towards = max(0.0, dot(to, sun));
        color = mix(color, glow, glowPower * pow(towards, 6.0));
        // A low sun colours the air along the horizon.
        float low = 1.0 - smoothstep(0.05, 0.35, abs(sun.y));
        float along = max(0.0, dot(normalize(to.xz), normalize(sun.xz)));
        color = mix(color, glow, 0.8 * low * glowPower * along * along * exp(-up * 7.0));
        float sunDisc = smoothstep(0.99955, 0.99972, dot(to, sun));
        color += vec3(1.0, 0.8, 0.55) * glowPower * (0.35 * pow(towards, 300.0) + 0.25 * pow(towards, 60.0)) * smoothstep(-0.12, 0.02, sun.y);
        color = mix(color, (hasLens ? 5.0 : 1.0) * vec3(1.0, 0.96, 0.86), sunDisc * (1.0 - smoothstep(0.1, 0.6, clouds)));
        if (clouds > 0.0) {
          // Heavy clouds, seen from below: they get smaller towards the horizon.
          vec2 on = to.xz / (up + 0.16);
          float heavy = spots(on * 0.9) + 0.55 * spots(on * 2.1 + 7.0) + 0.3 * spots(on * 4.7 + 3.0) + 0.15 * spots(on * 9.9);
          color *= 1.0 + 0.2 * clouds * heavy * smoothstep(0.02, 0.3, up);
        }

        if (night > 0.0) {
          // The Milky Way, a faint band that turns with the stars.
          vec3 s = starry * to;
          float band = exp(-pow((dot(s, normalize(vec3(0.5, 0.35, 0.8))) + 0.05) / 0.17, 2.0));
          vec2 on = vec2(atan(s.x, s.z) * 4.0, s.y * 5.0);
          float dust = 0.55 + 0.3 * spots(on * 1.3) + 0.2 * spots(on * 3.1 + 9.0) + 0.12 * spots(on * 7.7 + 4.0);
          color += night * night * band * max(0.0, dust) * smoothstep(0.02, 0.35, up) * vec3(0.045, 0.052, 0.08);

          float near = dot(to, moon);
          color += night * vec3(0.10, 0.13, 0.2) * (0.6 * pow(max(0.0, near), 900.0) + 0.35 * pow(max(0.0, near), 60.0));
          vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0)));
          vec2 face = vec2(dot(to, side), dot(to, cross(side, moon))) / 0.034;
          float r = length(face);
          if (near > 0.0 && r < 1.05) {
            // Dark plains, some craters, and an edge that is a little darker.
            float plains = smoothstep(-0.1, 0.5, spots(face * 1.6 + 3.0) + 0.4 * spots(face * 3.7 + 8.0));
            float bumps = 0.06 * spots(face * 9.0) + 0.05 * spots(face * 17.0);
            vec3 moonColor = vec3(0.93, 0.92, 0.86) * (0.92 - 0.38 * plains + bumps) * (1.0 - 0.18 * r * r);
            color = mix(color, moonColor, smoothstep(0.0, 0.5, night) * (1.0 - smoothstep(0.96, 1.02, r)));
          }
        }
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        // A dark sky has few colours to go through. Without this, their borders would show as rings.
        // The picture in the lens has the largest steps in blue: 1 in 32.
        float grain = chance(gl_FragCoord.xy) - 0.5;
        if (hasLens) gl_FragColor.rgb *= 1.0 + grain * vec3(0.016, 0.016, 0.032);
        else gl_FragColor.rgb += grain / 255.0;
      }`,
  });
}

/** Points of light, most of them faint. They twinkle, and fade near the horizon. */
function stars(material: ShaderMaterial): Points {
  const random = randomNumbers(17);
  const positions: number[] = [];
  const kinds: number[] = [];
  const band = new Vector3(0.5, 0.35, 0.8).normalize();
  const place = new Vector3();
  while (positions.length < STARS * 3) {
    place.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    if (place.length() > 1 || place.length() < 0.1) continue;
    place.normalize();
    // There are more of them in the Milky Way.
    if (random() > 0.45 + 0.55 * Math.exp(-(((place.dot(band) + 0.05) / 0.2) ** 2))) continue;
    positions.push(...place.multiplyScalar(9.8).toArray());
    kinds.push(random() ** 6, random(), random()); // brightness, warmth, twinkling
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("kind", new Float32BufferAttribute(kinds, 3));
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function starMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { night: { value: 0 }, time: { value: 0 }, pixels: { value: 1 } },
    vertexShader: `
      attribute vec3 kind;
      uniform float night, time, pixels;
      varying vec3 vColor;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * at;
        float up = at.y / length(at.xyz);
        float twinkle = 1.0 + 0.25 * sin(time * (1.5 + 3.0 * kind.z) + kind.z * 90.0) * (1.0 - 0.7 * smoothstep(0.1, 0.6, up));
        // The brightest come out first at dusk.
        float shown = smoothstep(0.9 - kind.x, 1.0 - 0.6 * kind.x, night + 0.02);
        vColor = mix(vec3(0.72, 0.83, 1.0), vec3(1.0, 0.86, 0.68), kind.y * kind.y) * (0.4 + 1.1 * kind.x) * twinkle * shown * smoothstep(0.02, 0.22, up);
        gl_PointSize = pixels * (1.9 + 2.8 * kind.x);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float away = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * (1.0 - smoothstep(0.35, 1.0, away)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function ridgeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: { foot: { value: new Color() }, top: { value: new Color() } },
    vertexShader: "attribute float high; varying float vHigh; void main() { vHigh = high; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 foot, top; varying float vHigh; void main() { gl_FragColor = vec4(mix(foot, top, vHigh), 1.0);\n#include <colorspace_fragment>\n}",
  });
}

/** A ring of mountains. Their feet disappear in the haze. `height` is a part of the distance. */
function mountains(distance: number, height: number, material: ShaderMaterial, seed: number): Mesh {
  const STEPS = 360;
  const positions: number[] = [];
  const highs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * 2 * Math.PI;
    // Whole numbers of waves, so that the ring closes.
    const ridge = 0.45 + 0.25 * Math.sin(angle * 3 + seed) + 0.18 * Math.sin(angle * 7 + seed * 2.3)
      + 0.16 * (1 - 2 * Math.abs(Math.sin(angle * 11 + seed * 1.7))) + 0.07 * (1 - 2 * Math.abs(Math.sin(angle * 29 + seed)));
    const [x, z] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    positions.push(x, -0.02 * distance, z, x, Math.max(0.05, ridge) * height * distance, z);
    highs.push(0, 1);
    if (i < STEPS) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("high", new Float32BufferAttribute(highs, 1));
  geometry.setIndex(indices);
  return new Mesh(geometry, material);
}

/** Each cloud is a row of flattened balls, larger in the middle. */
function clouds(material: MeshLambertMaterial): Group {
  const PUFFS = 7;
  const puffs = new InstancedMesh(new IcosahedronGeometry(1, 2), material, CLOUDS * PUFFS);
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
  puffs.renderOrder = 1; // in front of the stars
  return new Group().add(puffs);
}

/** A number from 0 to 1 that looks random, but is always the same for the same `n`. */
const varied = (n: number): number => {
  const value = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};
