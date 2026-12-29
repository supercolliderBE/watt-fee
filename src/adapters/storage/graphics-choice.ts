// SPDX-License-Identifier: AGPL-3.0-or-later
import { GRAPHICS_CHOICES, isGraphics, type Graphics, type GraphicsChoice } from "../../core/graphics.ts";

// Kept apart from the riders: it belongs to this computer, and must not travel to another one with a profile.
const CHOICE = "watt-fee.graphics";
const FOUND = "watt-fee.graphics-found";

export function loadGraphics(storage: Pick<Storage, "getItem">): GraphicsChoice {
  const saved = storage.getItem(CHOICE);
  return GRAPHICS_CHOICES.find((choice) => choice === saved) ?? "automatic";
}

export function saveGraphics(storage: Pick<Storage, "setItem">, choice: GraphicsChoice): void {
  storage.setItem(CHOICE, choice);
}

/** The level that was found automatically, to start with the next time. */
export function loadFoundGraphics(storage: Pick<Storage, "getItem">): Graphics | undefined {
  const saved = storage.getItem(FOUND);
  return isGraphics(saved) ? saved : undefined;
}

export function saveFoundGraphics(storage: Pick<Storage, "setItem">, level: Graphics): void {
  storage.setItem(FOUND, level);
}
