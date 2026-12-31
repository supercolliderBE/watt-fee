// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Graphics } from "../core/graphics.ts";
import type { CloudDetail } from "./clouds.ts";

export interface Detail {
  /** For each point of the screen, in both directions, at most. */
  mostPixels: number;
  shadowPixels: number;
  /** Shadows are drawn this far around a point ahead of the rider. */
  shadowM: number;
  /** Trees and bushes change to a simpler shape at this part of the usual distance. */
  treeDetail: number;
  grassM: number;
  /** The part of all grass and flowers that is drawn. */
  grassPart: number;
  hasBlur: boolean;
  /** In how many places it looks for each contact shadow. With 0, the picture is drawn straight on the screen, without glow. */
  contactSamples: number;
  /** Of the points that make up the hills far away, only one in so many is used, in both directions. */
  farStep: number;
  /** The same for the rider's body and clothes. */
  riderStep: number;
  clouds: CloudDetail;
}

export const DETAIL: Record<Graphics, Detail> = {
  simple: { mostPixels: 0.8, shadowPixels: 1024, shadowM: 60, treeDetail: 0.3, grassM: 40, grassPart: 0.4, hasBlur: false, contactSamples: 0, farStep: 3, riderStep: 2, clouds: { pixels: 2048, steps: 40 } },
  normal: { mostPixels: 1.15, shadowPixels: 2048, shadowM: 100, treeDetail: 0.6, grassM: 60, grassPart: 0.7, hasBlur: true, contactSamples: 8, farStep: 2, riderStep: 1, clouds: { pixels: 3072, steps: 64 } },
  beautiful: { mostPixels: 1.5, shadowPixels: 4096, shadowM: 130, treeDetail: 1, grassM: 75, grassPart: 1, hasBlur: true, contactSamples: 14, farStep: 1, riderStep: 1, clouds: { pixels: 4096, steps: 88 } },
};
