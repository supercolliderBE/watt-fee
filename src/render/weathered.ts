// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, type IUniform, type Material } from "three";

/** The same for everything outside. Snow lies above `snowFromM`, and `shine` is the sky that a wet road shows. */
export const OUTSIDE = { wetness: { value: 0 }, whiteness: { value: 0 }, snowFromM: { value: 1e5 }, shine: { value: new Color() } } satisfies Record<string, IUniform>;

const SNOW = /* glsl */ `
  if (whiteness > 0.0) {
    vec3 skyward = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    float heightM = cameraPosition.y - dot(vViewPosition, skyward);
    // First thin and in spots, and on what is not steep.
    float cold = smoothstep(-90.0, 90.0, heightM - snowFromM);
    float lies = smoothstep(0.35, 0.75, dot(normal, skyward) + 0.5 * whiteness * cold - 0.35);
    snowHere = min(1.0, 1.25 * whiteness * cold) * lies;
    SNOW_PLACE
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), snowHere);
  }`;

/** Lets snow lie on a Lambert material. `place` is code that may change `snowHere`, how much lies there. */
export function weathered<M extends Material>(material: M, place = ""): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, OUTSIDE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float wetness, whiteness, snowFromM;\nuniform vec3 shine;")
      .replace("#include <emissivemap_fragment>", `float snowHere = 0.0;\n${SNOW.replace("SNOW_PLACE", place)}\n#include <emissivemap_fragment>`);
  };
  material.customProgramCacheKey = () => `${key} outside ${place}`;
  return material;
}
