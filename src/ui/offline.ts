// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";

/** Saving routes in advance, to ride them without internet. */
export interface Offline {
  /** What is being saved now, and the part that is ready, from 0 to 1. Only one thing at a time. */
  job: { ids: readonly string[]; part: number } | undefined;
  /** These come with the desktop app, so there is nothing to save. */
  isIncluded(ids: readonly string[]): boolean;
  /** Undefined if they are not all saved. */
  bytesOf(ids: readonly string[]): Promise<number | undefined>;
  /** Gives a message for the rider, or nothing if all went well. */
  save(ids: readonly string[]): Promise<string>;
  stop(): void;
  remove(ids: readonly string[]): Promise<void>;
  /** Returns a function that ends it. */
  onChange(listener: () => void): () => void;
}

export const sizeOf = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/** Adds the buttons to save one or more routes for riding without internet, or to delete what was saved. */
export function showOffline(parent: HTMLElement, ids: readonly string[], offline: Offline): void {
  if (offline.isIncluded(ids)) return;
  const place = document.createElement("div");
  place.className = "offline";
  parent.append(place);
  const text = document.createElement("p");
  text.setAttribute("role", "status");
  const button = document.createElement("button");
  let message = "";
  let shown = 0;

  const isMine = () => offline.job?.ids.join() === ids.join();
  const show = async () => {
    if (isMine()) {
      shown++;
      text.textContent = `Saving for offline: ${Math.floor(offline.job!.part * 100)} %. Leave the game open, and do not change the route.`;
      button.textContent = "Stop";
      button.disabled = false;
      button.onclick = () => offline.stop();
      place.replaceChildren(text, button);
      return;
    }
    const now = ++shown;
    const bytes = await offline.bytesOf(ids).catch(() => undefined);
    if (now !== shown) return; // something changed meanwhile
    if (bytes !== undefined) {
      text.textContent = message || `✓ Saved for offline (${sizeOf(bytes)}). You can ride ${ids.length > 1 ? "these" : "this"} without internet.`;
      button.textContent = "Remove from offline";
      button.disabled = offline.job !== undefined;
      button.onclick = () => {
        button.disabled = true;
        message = "";
        offline.remove(ids).catch((error: unknown) => (message = `Not removed: ${reasonOf(error)}`)).finally(() => void show());
      };
    } else {
      text.textContent = message || (offline.job ? "Something else is being saved for offline. Wait until that is ready."
        : ids.length > 1 ? "Downloads the maps of all these routes, so that you can ride them without internet. A long tour can take about 300 MB."
          : "Downloads the maps of this route, so that you can ride it without internet. Usually 2 to 10 MB, and up to about 35 for a long stage.");
      button.textContent = ids.length > 1 ? `Save all ${ids.length} for offline` : "Save for offline";
      button.disabled = offline.job !== undefined;
      button.onclick = () => {
        message = "";
        offline.save(ids).then((result) => (message = result), (error: unknown) => {
          message = error instanceof Error && error.name === "QuotaExceededError" ? "There is not enough room in this browser. Remove other routes from offline, or free some space on the disk."
            : `Not everything could be saved: ${reasonOf(error)} Try again to go on from there.`;
        }).finally(() => void show());
      };
    }
    place.replaceChildren(text, button);
  };
  const end = offline.onChange(() => (place.isConnected ? void show() : end()));
  void show();
}
