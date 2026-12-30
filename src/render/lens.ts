// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DepthTexture, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RedFormat, ShaderMaterial, RGBFormat, UnsignedByteType, UnsignedInt101111Type,
  UnsignedIntType, Vector2, WebGLRenderTarget, type IUniform, type PerspectiveCamera, type WebGLRenderer,
} from "three";
import { LAYERS } from "./depth-layers.ts";
import { SPOT_UNIFORMS, SPOTS } from "./shading.ts";

const SMOOTH_EDGES = 4; // samples for each pixel
const CONTACT_PART = 2; // contact shadows are made in a picture that is this many times smaller, in both directions
const GLOW_PARTS = [4, 16] as const; // the same for the glow: a small one, and a wide one around it

/** Where a pixel is, as seen from the camera. */
const PLACE = /* glsl */ `
uniform sampler2D depth;
uniform vec2 distances, slopes;
vec3 placeAt(vec2 at) {
  // Always the middle of a pixel: exactly between two, flat ground would get stripes.
  vec2 size = vec2(textureSize(depth, 0));
  vec2 cell = clamp(floor(at * size + 0.01), vec2(0.0), size - 1.0);
  float away = distances.x * distances.y / (distances.y - min(1.0, texelFetch(depth, ivec2(cell), 0).r / ${LAYERS.landscape[1]}) * (distances.y - distances.x));
  return vec3(((cell + 0.5) / size * 2.0 - 1.0) * slopes * away, -away);
}
float awayAt(vec2 at) {
  return -placeAt(at).z;
}
`;

/**
 * Soft darkness where things meet, such as below a tree or beside a post: how much of the space around each point is
 * filled. After "Scalable Ambient Obscurance" (McGuire, Mara and Luebke, 2012).
 */
const contactCode = (samples: number) => `
  uniform vec2 pixel;
  varying vec2 at;
  ${PLACE}
  // The direction of the surface, from the neighbours that are closest: the others may belong to something else.
  vec3 slope(vec3 here, vec2 step_) {
    vec3 a = placeAt(at + step_) - here;
    vec3 b = here - placeAt(at - step_);
    return abs(a.z) < abs(b.z) ? a : b;
  }
  void main() {
    vec3 here = placeAt(at);
    float away = -here.z;
    gl_FragColor = vec4(1.0);
    if (away > 350.0) return;
    vec3 out_ = normalize(cross(slope(here, vec2(pixel.x, 0.0)), slope(here, vec2(0.0, pixel.y))));
    // Further away only larger things can be seen, so there it looks further around.
    float reach = 0.45 + 0.045 * min(away, 90.0);
    vec2 reachOn = min(vec2(0.12), 0.5 * reach / (away * slopes));
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float turn = fract((cell.x * 5.0 + cell.y * 11.0 + cell.x * cell.y * 3.0) / 16.0) * 6.2832;
    float sum = 0.0;
    for (int i = 0; i < ${samples}; i++) {
      float part = (float(i) + 0.5) / ${samples}.0;
      float angle = part * 6.2832 * ${samples > 10 ? 7 : 5}.0 + turn;
      vec3 to = placeAt(at + vec2(cos(angle), sin(angle)) * part * reachOn) - here;
      float square = dot(to, to);
      float near = max(0.0, 1.0 - square / (reach * reach));
      sum += near * near * near * max(0.0, dot(to, out_) - 0.015 - 0.002 * away) * reach / (square + 0.01 * reach * reach);
    }
    // Never quite dark, or trees would be black at night.
    float open = 0.28 + 0.72 * max(0.0, 1.0 - 2.1 * sum / ${samples}.0);
    gl_FragColor.r = mix(open, 1.0, smoothstep(150.0, 350.0, away));
  }`;

/** Takes away the pattern of the step before, but not across the edge of something. */
const SOFTEN = /* glsl */ `
  uniform sampler2D contact;
  uniform vec2 pixel;
  varying vec2 at;
  ${PLACE}
  void main() {
    float away = awayAt(at);
    vec2 sum = vec2(0.0001 * texture2D(contact, at).r, 0.0001);
    for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
      vec2 there = at + (vec2(x, y) - 1.5) * pixel;
      float same = max(0.0, 1.0 - abs(awayAt(there) - away) / (0.15 + 0.04 * away));
      sum += vec2(texture2D(contact, there).r, 1.0) * same;
    }
    gl_FragColor = vec4(sum.x / sum.y);
  }`;

/** Only what is brighter than white paper glows. */
const BRIGHT = /* glsl */ `
  uniform sampler2D picture;
  uniform vec2 pixel;
  varying vec2 at;
  vec3 bright(vec2 there) {
    vec3 color = min(texture2D(picture, there).rgb, vec3(6.0));
    float most = max(color.r, max(color.g, color.b));
    return color * smoothstep(0.85, 1.7, most);
  }
  void main() {
    gl_FragColor = vec4(0.25 * (bright(at + pixel * 0.25) + bright(at - pixel * 0.25) + bright(at + vec2(0.25, -0.25) * pixel) + bright(at + vec2(-0.25, 0.25) * pixel)), 1.0);
  }`;

const SMEAR = /* glsl */ `
  uniform sampler2D picture;
  uniform vec2 along;
  varying vec2 at;
  void main() {
    vec4 sum = vec4(0.0);
    float all = 0.0;
    for (int i = -6; i <= 6; i++) {
      float part = exp(-float(i * i) / 14.0);
      sum += texture2D(picture, at + along * float(i)) * part;
      all += part;
    }
    gl_FragColor = sum / all;
  }`;

/** Puts everything together, and turns light into the colours of a screen. */
const DEVELOP = /* glsl */ `
  uniform sampler2D picture, contact, glowSmall, glowWide;
  varying vec2 at;
  ${SPOTS}
  // Like film: up to a certain brightness nothing changes, and from there it goes to white slowly, and never quite gets there.
  vec3 film(vec3 color) {
    const float START = 0.58;
    float most = max(color.r, max(color.g, color.b));
    if (most <= START) return color;
    float room = 1.0 - START;
    float shown = 1.0 - room * room / (most - START + room);
    // Very bright light has less colour.
    return mix(color * shown / most, vec3(shown), 1.0 - 1.0 / (1.0 + 0.18 * (most - shown)));
  }
  void main() {
    vec3 color = texture2D(picture, at).rgb;
    // The darkness keeps a little of the colour around it, which looks softer than grey.
    float open = texture2D(contact, at).r;
    color *= mix(vec3(open), vec3(1.0), 0.12 * (1.0 - open) * vec3(0.7, 0.8, 1.3));
    color += 0.16 * texture2D(glowSmall, at).rgb + 0.22 * texture2D(glowWide, at).rgb;
    color = film(color * 1.18);
    // A little more difference between dark and light, and colours that are less loud where they are strongest.
    float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float loud = max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b));
    color = mix(color, vec3(grey), 0.15 * smoothstep(0.1, 0.6, loud));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(gl_FragColor.rgb, smoothstep(0.0, 1.0, gl_FragColor.rgb), 0.12);
    // A dark sky has few colours to go through. Without this, their borders would show as rings.
    gl_FragColor.rgb += (chance(gl_FragCoord.xy) - 0.5) / 255.0;
  }`;

/** Draws one of the steps above over a whole picture. */
const step = (fragmentShader: string, names: readonly string[]) => new ShaderMaterial({
  depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { ...Object.fromEntries(names.map((name): [string, IUniform] => [name, { value: null }])), ...SPOT_UNIFORMS },
  vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader,
});

/**
 * What a camera does with light. The world is drawn in a picture that can hold light brighter than a screen can show.
 * It gets contact shadows and a glow around bright light, and is then put on the screen.
 */
export class Lens {
  /** In a small format, because it is large and most of the work is in filling it. */
  private world = new WebGLRenderTarget(1, 1, { type: UnsignedInt101111Type, format: RGBFormat, samples: SMOOTH_EDGES, depthTexture: new DepthTexture(1, 1, UnsignedIntType) });
  private contacts = [0, 1].map(() => new WebGLRenderTarget(1, 1, { type: UnsignedByteType, format: RedFormat, depthBuffer: false }));
  private glows = GLOW_PARTS.map(() => [0, 1].map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })));
  private contact: ShaderMaterial;
  private soften = step(SOFTEN, ["contact", "pixel", "depth", "distances", "slopes"]);
  private bright = step(BRIGHT, ["picture", "pixel"]);
  private smear = step(SMEAR, ["picture", "along"]);
  private develop = step(DEVELOP, ["picture", "contact", "glowSmall", "glowWide"]);
  private screen = new Mesh(new PlaneGeometry(2, 2), this.develop);
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new Vector2();

  /** `samples` is in how many places it looks for each contact shadow. */
  constructor(samples: number) {
    this.contact = step(contactCode(samples), ["pixel", "depth", "distances", "slopes"]);
    this.screen.frustumCulled = false;
    this.world.depthTexture!.minFilter = this.world.depthTexture!.magFilter = NearestFilter;
  }

  /** What is drawn from now on goes through the lens, until `show`. */
  open(renderer: WebGLRenderer): void {
    renderer.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    if (this.world.width !== x || this.world.height !== y) {
      const smaller = (target: WebGLRenderTarget, part: number) => target.setSize(Math.ceil(x / part), Math.ceil(y / part));
      this.world.setSize(x, y);
      for (const target of this.contacts) smaller(target, CONTACT_PART);
      this.glows.forEach((pair, i) => pair.forEach((target) => smaller(target, GLOW_PARTS[i]!)));
    }
    this.world.samples = SMOOTH_EDGES;
    renderer.setRenderTarget(this.world);
    this.world.samples = 0; // see focus()
  }

  /**
   * Only one more thing will be drawn. After everything that it draws, Three.js mixes the samples of each pixel, if there
   * are any. For a large picture that takes long, so until now it was told that there are none.
   */
  focus(): void {
    this.world.samples = SMOOTH_EDGES;
  }

  /** `view` is the camera that was used since `focus`. */
  show(renderer: WebGLRenderer, view: PerspectiveCamera): void {
    const up = Math.tan((view.fov * Math.PI) / 360);
    const place = { depth: this.world.depthTexture, distances: new Vector2(view.near, view.far), slopes: new Vector2(up * view.aspect, up) };
    const [rough, soft] = this.contacts as [WebGLRenderTarget, WebGLRenderTarget];
    const pixel = new Vector2(1 / rough.width, 1 / rough.height);
    this.run(renderer, this.contact, { ...place, pixel }, rough);
    this.run(renderer, this.soften, { ...place, pixel, contact: rough.texture }, soft);

    let from = this.world;
    for (const [target, other] of this.glows as [WebGLRenderTarget, WebGLRenderTarget][]) {
      const [x, y] = [1 / target.width, 1 / target.height];
      // The wide glow is made from the small one, which has only bright light in it.
      if (from === this.world) this.run(renderer, this.bright, { picture: from.texture, pixel: new Vector2(x, y) }, target);
      this.run(renderer, this.smear, { picture: from === this.world ? target.texture : from.texture, along: new Vector2(x, 0) }, other);
      this.run(renderer, this.smear, { picture: other.texture, along: new Vector2(0, y) }, target);
      from = target;
    }
    const [small, wide] = this.glows.map(([target]) => target!.texture);
    this.run(renderer, this.develop, { picture: this.world.texture, contact: soft.texture, glowSmall: small, glowWide: wide }, null);
  }

  dispose(): void {
    this.world.depthTexture?.dispose();
    for (const target of [this.world, ...this.contacts, ...this.glows.flat()]) target.dispose();
    for (const material of [this.contact, this.soften, this.bright, this.smear, this.develop]) material.dispose();
    this.screen.geometry.dispose();
  }

  private run(renderer: WebGLRenderer, material: ShaderMaterial, values: Record<string, unknown>, target: WebGLRenderTarget | null): void {
    for (const [name, value] of Object.entries(values)) material.uniforms[name]!.value = value;
    this.screen.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.screen, this.camera);
  }
}
