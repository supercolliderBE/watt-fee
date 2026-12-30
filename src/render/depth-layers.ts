// SPDX-License-Identifier: AGPL-3.0-or-later
import type { WebGLRenderer } from "three";

/**
 * The world is drawn in three layers, each with its own camera. A graphics card remembers how far away each point is, as
 * a number from 0 to 1, and each layer gets its own part of those numbers: the landscape is always in front of the hills
 * far away, and those are in front of the sky. Clearing the numbers in between would do the same, but is slower, and on
 * some graphics cards it spoils the smooth edges of what was drawn before.
 */
export const LAYERS = { landscape: [0, 0.9], farLand: [0.9, 0.99], sky: [0.99, 1], all: [0, 1] } as const;

/** For everything that is drawn from now on. Three.js does not know this setting, so `all` has to follow at the end. */
export function useLayer(renderer: WebGLRenderer, layer: keyof typeof LAYERS): void {
  const [from, to] = LAYERS[layer];
  renderer.getContext().depthRange(from, to);
}
