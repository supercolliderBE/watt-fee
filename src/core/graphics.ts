// SPDX-License-Identifier: AGPL-3.0-or-later

/** How much is drawn. It changes nothing about the ride itself. From light to heavy work for the computer. */
export const GRAPHICS = ["simple", "normal", "beautiful"] as const;
export type Graphics = (typeof GRAPHICS)[number];
export const isGraphics = (value: unknown): value is Graphics => (GRAPHICS as readonly unknown[]).includes(value);
