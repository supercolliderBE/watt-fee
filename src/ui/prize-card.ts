// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Prize } from "../core/ride/prize.ts";
import { addPart } from "./ride-screen.ts";

let closeLast: (() => void) | undefined;

/** Shows a daft prize for a moment. A click on it closes it, and then `closed` is called. */
export function showPrize(parent: HTMLElement, { heading, title, facts, stamp }: Prize, lastsMs: number, closed: () => void): void {
  closeLast?.();
  const card = addPart(parent, "card prize", "button");
  card.title = "Click to close";
  const add = (tag: string, text: string, className = "") => {
    const part = addPart(card, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  add("b", heading, "prize-heading");
  add("span", "From now on you may call yourself", "prize-soft");
  add("span", title, "prize-title");
  for (const fact of facts) add("span", fact);
  // The snack jumps on the card, and leaves its stamp.
  add("span", "✓", "prize-check").setAttribute("aria-label", "Done");
  add("span", stamp, "prize-stamp").setAttribute("aria-hidden", "true");
  const close = () => {
    clearTimeout(timer);
    card.remove();
    if (closeLast === close) closeLast = undefined;
    closed();
  };
  const timer = setTimeout(close, lastsMs);
  closeLast = close;
  card.addEventListener("click", close);
}
