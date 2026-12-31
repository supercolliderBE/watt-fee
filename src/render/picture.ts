// SPDX-License-Identifier: AGPL-3.0-or-later
import { CanvasTexture, MeshLambertMaterial, SRGBColorSpace } from "three";
import { lampLit } from "./lamps.ts";

const FONT = "800 100px system-ui, sans-serif";

/** A picture made with the browser's own drawing tools. */
export function picture(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void): MeshLambertMaterial {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const pen = canvas.getContext("2d")!;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  draw(pen);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return lampLit(new MeshLambertMaterial({ map }));
}

export function write(pen: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, widest?: number, isItalic = false): void {
  pen.font = (isItalic ? "italic " : "") + FONT.replace("100", String(size));
  pen.fillStyle = color;
  pen.fillText(text, x, y, widest);
}
