// SPDX-License-Identifier: AGPL-3.0-or-later
import { FramebufferTexture, Mesh, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, type WebGLRenderer } from "three";

const LENGTH = 0.075; // of the picture, at its edges and at full strength

/** Smears the sides of the picture away from the middle, as they rush past. The rider and the road ahead stay sharp. */
export class SpeedBlur {
  private picture = new FramebufferTexture(1, 1);
  private size = new Vector2();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material = new ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { picture: { value: this.picture }, strength: { value: 0 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D picture;
      uniform float strength;
      varying vec2 at;
      void main() {
        vec2 out_ = at - vec2(0.5, 0.52);
        float far = smoothstep(0.2, 0.62, length(out_ * vec2(1.0, 0.55)));
        // Not the sky: the moon and the stars are much too far away to rush past.
        far *= 1.0 - smoothstep(0.55, 0.72, at.y);
        vec2 step_ = out_ * far * strength * ${LENGTH.toFixed(3)} / 5.0;
        // Every pixel starts a little differently, or the smear would show as separate copies.
        float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 10; i++) sum += texture2D(picture, at - step_ * (float(i) + start)).rgb;
        gl_FragColor = vec4(sum / 10.0, 1.0);
      }`,
  });
  private screen = new Mesh(new PlaneGeometry(2, 2), this.material);

  constructor() {
    this.screen.frustumCulled = false;
  }

  /** Changes what was just drawn. `strength` is from 0 to 1. */
  draw(renderer: WebGLRenderer, strength: number): void {
    if (strength < 0.02) return;
    renderer.getDrawingBufferSize(this.size);
    if (this.picture.image.width !== this.size.x || this.picture.image.height !== this.size.y) {
      this.picture.dispose();
      this.picture = new FramebufferTexture(this.size.x, this.size.y);
      this.material.uniforms.picture!.value = this.picture;
    }
    this.material.uniforms.strength!.value = strength;
    renderer.copyFramebufferToTexture(this.picture);
    renderer.render(this.screen, this.camera);
  }
}
