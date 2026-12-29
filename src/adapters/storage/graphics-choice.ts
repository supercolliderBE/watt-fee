// SPDX-License-Identifier: AGPL-3.0-or-later
import { isGraphics, type Graphics } from "../../core/graphics.ts";

const KEY = "watt-fee.graphics";

/** Kept apart from the riders: it belongs to this computer, and must not travel to another one with a profile. */
export function loadGraphics(storage: Pick<Storage, "getItem">): Graphics | undefined {
  const saved = storage.getItem(KEY);
  return isGraphics(saved) ? saved : undefined;
}

export function saveGraphics(storage: Pick<Storage, "setItem">, graphics: Graphics): void {
  storage.setItem(KEY, graphics);
}
