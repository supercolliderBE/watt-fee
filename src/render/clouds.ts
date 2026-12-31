// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BackSide, Color, CustomBlending, Data3DTexture, HalfFloatType, LinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGFormat,
  Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { Daylight } from "./daylight.ts";
import { randomNumbers, SPOT_UNIFORMS, SPOTS } from "./shading.ts";

const DRIFT = 0.0015; // radians a second
const PARTS = 64; // the picture of the clouds is made in so many upright strips, one for each picture on the screen
const FADE_S = 0.8;
const NOISE_SIZE = 64;

/** How wide the picture of all clouds around is, and in how many places it looks along each line of sight. */
export interface CloudDetail { pixels: number; steps: number }

/**
 * Clouds with a real thickness, through which the light of the sun finds its way. That is much work, so a picture of the whole
 * sky is made of them, a strip at a time. When it is ready, it fades in over the one before, which had the light of a moment ago.
 */
export class Clouds {
  readonly mesh: Mesh;
  private shown: ShaderMaterial;
  private maker: ShaderMaterial;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pictures: [WebGLRenderTarget, WebGLRenderTarget] | undefined;
  private detail: CloudDetail;
  /** The strip that is made next. After the last, the new picture fades in. */
  private strip = 0;
  private turn = 0;

  /** Another `seed` gives other clouds. */
  constructor(detail: CloudDetail, seed: number) {
    this.detail = detail;
    this.maker = makerMaterial();
    this.maker.uniforms.shift!.value.set((seed * 37.3) % 400, 0, (seed * 91.7) % 400);
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.maker));
    this.shown = shownMaterial();
    this.mesh = new Mesh(new SphereGeometry(9, 48, 24), this.shown);
    this.mesh.renderOrder = 1; // in front of the stars
  }

  setDetail(detail: CloudDetail): void {
    if (detail.pixels === this.detail.pixels && detail.steps === this.detail.steps) return;
    this.detail = detail;
    this.pictures?.forEach((picture) => picture.dispose());
    this.pictures = undefined;
  }

  /** Makes the next strip. The first time, all of them. */
  prepare(renderer: WebGLRenderer, light: Daylight, elapsedS: number): void {
    this.turn += DRIFT * elapsedS;
    const { uniforms } = this.shown;
    // Below a grey sky there are no separate clouds.
    uniforms.seen!.value = 1 - Math.min(1, 1.3 * light.clouds);
    this.mesh.visible = uniforms.seen!.value > 0;
    if (!this.mesh.visible && this.pictures) return;
    const isFirst = !this.pictures;
    const [current, next] = (this.pictures ??= this.makePictures());
    if (this.strip === 0) this.setLight(light);
    if (this.strip < PARTS) {
      const target = renderer.getRenderTarget();
      const { width, height } = next;
      const wide = width / PARTS;
      next.scissorTest = true;
      if (isFirst) {
        next.scissor.set(0, 0, width, height);
        this.strip = PARTS;
      } else next.scissor.set(this.strip++ * wide, 0, wide, height);
      renderer.setRenderTarget(next);
      renderer.render(this.scene, this.camera);
      renderer.setRenderTarget(target);
      uniforms.fresh!.value = isFirst ? 1 : 0;
    } else uniforms.fresh!.value += elapsedS / FADE_S;
    Object.assign(uniforms.before!, { value: current.texture });
    Object.assign(uniforms.after!, { value: next.texture });
    uniforms.turn!.value = this.turn;
    if (uniforms.fresh!.value < 1) return;
    if (this.strip < PARTS) return;
    // What is new now is the old one from here on.
    this.pictures = [next, current];
    uniforms.before!.value = next.texture;
    uniforms.fresh!.value = 0;
    this.strip = 0;
  }

  private setLight(light: Daylight): void {
    const { uniforms } = this.maker;
    // The clouds themselves turn, so for them the sun goes the other way.
    uniforms.sun!.value.copy(light.from).applyAxisAngle(UP, -this.turn);
    uniforms.sunLight!.value.copy(light.light).multiplyScalar((light.lightPower / 3) * (1 - 0.8 * light.night)); // the moon lights them much less than the land, which has to be seen
    uniforms.skyLight!.value.copy(light.above).lerp(light.high, 0.25).multiplyScalar((light.aroundPower / 1.5) * (1 - 0.8 * light.night));
    uniforms.groundLight!.value.copy(light.below).multiplyScalar((light.aroundPower / 1.5) * (1 - 0.6 * light.night));
    uniforms.haze!.value.copy(light.haze);
    uniforms.steps!.value = this.detail.steps;
  }

  private makePictures(): [WebGLRenderTarget, WebGLRenderTarget] {
    const make = () => {
      const picture = new WebGLRenderTarget(this.detail.pixels, this.detail.pixels * 3 / 16, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
      picture.texture.wrapS = RepeatWrapping;
      return picture;
    };
    this.strip = 0;
    return [make(), make()];
  }
}

const UP = new Vector3(0, 1, 0);

/** On the inside of a ball. The picture has all directions around from left to right, and from the horizon to right above, with more room low down. */
const shownMaterial = () => new ShaderMaterial({
  side: BackSide, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  uniforms: { before: { value: null }, after: { value: null }, fresh: { value: 0 }, seen: { value: 1 }, turn: { value: 0 } },
  vertexShader: "varying vec3 vTo; void main() { vTo = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D before, after;
    uniform float fresh, seen, turn;
    varying vec3 vTo;
    void main() {
      vec3 to = normalize(vTo);
      if (to.y <= 0.0) discard;
      vec2 on = vec2((atan(to.z, to.x) + turn) / 6.2831853, sqrt(to.y));
      vec4 cloud = seen * mix(texture2D(before, on), texture2D(after, on), clamp(fresh, 0.0, 1.0));
      if (cloud.a < 0.002) discard;
      gl_FragColor = vec4(cloud.rgb / cloud.a, 1.0);
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * cloud.a, cloud.a);
    }`,
});

/** Looks through the layer of air with clouds in it, in steps, and at each step towards the sun: how much of its light gets there? */
const makerMaterial = () => new ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    sun: { value: new Vector3() }, sunLight: { value: new Color() }, skyLight: { value: new Color() }, groundLight: { value: new Color() }, haze: { value: new Color() },
    steps: { value: 64 }, shift: { value: new Vector3() }, billows: { value: billows() }, ...SPOT_UNIFORMS,
  },
  vertexShader: "varying vec2 vOn; void main() { vOn = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `
    precision highp sampler3D;
    uniform vec3 sun, sunLight, skyLight, groundLight, haze;
    uniform float steps;
    uniform vec3 shift; // to another part of the sky
    uniform sampler3D billows;
    varying vec2 vOn;
    ${SPOTS}
    const float EARTH = 6371.0, LOW = 1.25, HIGH = 2.95; // kilometres

    // How dense a cloud is at a place, in kilometres. The bottom is flat, and what is wider also grows higher.
    float density(vec3 p, float high, bool isFine) {
      float cover = 0.5 + 0.36 * spots(p.xz / 5.3 + 11.0) + 0.24 * spots(p.xz / 1.9 + 3.0);
      cover = smoothstep(0.45, 0.95, cover);
      if (cover <= 0.0) return 0.0;
      float shape = smoothstep(0.0, 0.07, high) * (1.0 - smoothstep(0.25 * cover, 0.15 + 0.95 * cover, high));
      float body = texture(billows, p / 2.6).r * shape;
      float d = clamp((body - 1.0 + 0.93 * cover) / (0.93 * cover), 0.0, 1.0);
      if (d <= 0.0 || !isFine) return d;
      // Its edges are like cauliflower, and thinner at the bottom.
      float eaten = texture(billows, p / 0.62 + 0.3).g * 0.55 + texture(billows, p / 0.23).g * 0.3 + texture(billows, p / 0.09).g * 0.15;
      return clamp(d - 0.62 * (1.0 - eaten) * (1.0 - d), 0.0, 1.0);
    }

    float towardsSide(float along, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * along, 1.5); }

    void main() {
      float around = vOn.x * 6.2831853;
      float up = max(vOn.y * vOn.y, 0.0005);
      float flatPart = sqrt(1.0 - up * up);
      vec3 to = vec3(cos(around) * flatPart, up, sin(around) * flatPart);
      // The earth is round, so clouds go down to the horizon.
      float b = EARTH * up;
      float from = sqrt(b * b + 2.0 * EARTH * LOW + LOW * LOW) - b;
      float until = min(sqrt(b * b + 2.0 * EARTH * HIGH + HIGH * HIGH) - b, from + 14.0);
      float stepKm = (until - from) / steps;
      float along = dot(to, sun);
      // Most light goes on almost straight, so that thin edges shine around the sun.
      float phase = 0.62 * towardsSide(along, 0.55) + 0.28 * towardsSide(along, -0.2) + 0.16 * min(11.0, towardsSide(along, 0.88));
      float left = 1.0; // of the light from behind
      vec3 light = vec3(0.0);
      float at = from + stepKm * chance(gl_FragCoord.xy);
      float farKm = 0.0, weight = 0.0;
      for (float i = 0.0; i < steps; i++, at += stepKm) {
        vec3 p = to * at;
        float high = (length(p + vec3(0.0, EARTH, 0.0)) - EARTH - LOW) / (HIGH - LOW);
        float d = density(p + shift, high, true);
        if (d <= 0.0) continue;
        float thick = 0.0;
        float ahead = 0.05;
        for (int k = 0; k < 6; k++) {
          vec3 q = p + sun * ahead;
          thick += density(q + shift, high + sun.y * ahead / (HIGH - LOW), k < 2) * ahead * 0.75;
          ahead *= 1.65;
        }
        // Light that bounces about in a cloud comes further than light that goes straight.
        float through = thick * 32.0;
        vec3 sunny = sunLight * (0.72 * phase * exp(-through) + 0.42 * exp(-0.22 * through) + 0.16 * exp(-0.05 * through)) * (1.0 - 0.55 * exp(-d * 9.0) * (0.5 - 0.5 * along));
        vec3 shade = mix(groundLight * 0.42 + skyLight * 0.2, skyLight * 0.62, clamp(high * 1.4, 0.0, 1.0));
        float passes = exp(-d * stepKm * 30.0);
        light += left * (1.0 - passes) * (sunny + shade);
        farKm += left * (1.0 - passes) * at;
        weight += left * (1.0 - passes);
        left *= passes;
        if (left < 0.01) break;
      }
      float covered = 1.0 - left;
      if (weight > 0.0) {
        // The air in between.
        float air = 1.0 - exp(-max(0.0, farKm / weight - 3.0) / 24.0);
        light = mix(light, haze * covered, air);
        covered *= 1.0 - smoothstep(25.0, 95.0, farKm / weight) * 0.9;
        light *= covered / max(1.0 - left, 0.0001);
      }
      // Ice, much higher: thin veils that the wind drew out.
      float iceKm = sqrt(b * b + 2.0 * EARTH * 8.5) - b;
      vec2 ice = to.xz * iceKm + shift.xz;
      vec2 bent = ice + 2.2 * vec2(spots(ice / 9.0), spots(ice / 9.0 + 20.0));
      vec2 drawn = vec2(bent.x * 0.86 + bent.y * 0.5, bent.y * 0.86 - bent.x * 0.5) / vec2(7.0, 1.3);
      float veil = 0.5 * spots(drawn * 0.7) + 0.28 * spots(drawn * 1.9 + 4.0) + 0.16 * spots(drawn * vec2(3.1, 5.0) + 8.0) + 0.09 * spots(drawn * vec2(6.0, 13.0));
      veil = smoothstep(-0.05, 0.85, veil + 0.35 * spots(ice / 21.0 + 6.0)) * exp(-iceKm / 60.0) * 0.55;
      vec3 iceLight = sunLight * (0.55 + 0.16 * phase) + skyLight * 0.3;
      light += (1.0 - covered) * veil * mix(iceLight, haze, 1.0 - exp(-iceKm / 45.0));
      covered += (1.0 - covered) * veil;
      gl_FragColor = vec4(light, covered);
    }`,
});

/** Variation in all three directions, that repeats without a seam: round lumps in many sizes. The first number is for whole clouds, the second for their edges. */
function billows(): Data3DTexture {
  const random = randomNumbers(91);
  const size = NOISE_SIZE;
  /** How near a place is to the nearest of many points, one in each cell: 1 at the point itself. */
  const lumps = (cells: number) => {
    const points = Float32Array.from({ length: cells ** 3 * 3 }, () => random());
    const values = new Float32Array(size ** 3);
    const scale = cells / size;
    const wrapped = Int32Array.from({ length: cells + 2 }, (_, i) => (i - 1 + cells) % cells);
    for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      const px = x * scale, py = y * scale, pz = z * scale;
      const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
      let nearest = 1; // further away counts as this
      for (let c = cz - 1; c <= cz + 1; c++) for (let b = cy - 1; b <= cy + 1; b++) {
        const row = (wrapped[c + 1]! * cells + wrapped[b + 1]!) * cells;
        for (let a = cx - 1; a <= cx + 1; a++) {
          const at = 3 * (row + wrapped[a + 1]!);
          const dx = a + points[at]! - px, dy = b + points[at + 1]! - py, dz = c + points[at + 2]! - pz;
          const away = dx * dx + dy * dy + dz * dz;
          if (away < nearest) nearest = away;
        }
      }
      values[i] = 1 - Math.sqrt(nearest);
    }
    return values;
  };
  const [large, middle, small, tiny] = [lumps(4), lumps(8), lumps(14), lumps(22)] as const;
  const pixels = new Uint8Array(size ** 3 * 2);
  for (let i = 0; i < size ** 3; i++) {
    pixels[i * 2] = 255 * Math.min(1, Math.max(0, 0.16 + 0.75 * large[i]! + 0.42 * middle[i]! + 0.16 * small[i]!));
    pixels[i * 2 + 1] = 255 * Math.min(1, 0.6 * middle[i]! + 0.4 * small[i]! + 0.25 * tiny[i]!);
  }
  const texture = new Data3DTexture(pixels, size, size, size);
  texture.format = RGFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
