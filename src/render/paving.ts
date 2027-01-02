// SPDX-License-Identifier: AGPL-3.0-or-later

/** The slabs of a pavement and of squares, at `p` in metres. `slab` is 0 in the joints between them and 1 elsewhere. Needs SPOTS. */
export const PAVING = /* glsl */ `
vec3 paving(vec3 color, vec2 p, out float slab) {
  vec2 cell = p / 0.6;
  cell.x += 0.5 * mod(floor(cell.y), 2.0);
  // Joints that are thinner than a pixel would flicker.
  vec2 pixel = fwidth(p) / 0.6;
  float near = 1.0 - smoothstep(0.08, 0.35, max(pixel.x, pixel.y));
  vec2 edge = min(fract(cell), 1.0 - fract(cell));
  slab = mix(1.0, smoothstep(0.008, 0.03, min(edge.x, edge.y)), near);
  color *= 1.0 + 0.06 * spots(p * 0.35) + 0.05 * spots(p * 1.7 + 9.0) + near * (0.14 * (chance(floor(cell)) - 0.5) + 0.05 * spots(p * 21.0));
  return color * mix(0.62, 1.0, slab);
}
`;
