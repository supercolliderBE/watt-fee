// SPDX-License-Identifier: AGPL-3.0-or-later
import type { StageCue } from "../core/workout/stage-cues.ts";
import { addPart } from "./ride-screen.ts";

const COUNT = 3;

/** Shows the countdown to a new stage of a training program, and what the stage is, below the numbers in `parent`. `snacks` are eaten while it counts. Returns functions that update it and take it away. */
export function showStageCue(parent: HTMLElement, snacks: readonly string[], describe: (step: (StageCue & { kind: "stage" })["step"]) => string) {
  // It is read aloud too, but never stands in the way of a click.
  const place = addPart(parent, "stage-cue");
  place.setAttribute("role", "status");
  let shown = "";
  return {
    update(cue: StageCue | undefined): void {
      const key = !cue ? "" : cue.kind === "count" ? `count ${cue.left}` : `stage ${cue.number} ${cue.joke}`;
      if (key === shown) return;
      shown = key;
      place.replaceChildren();
      if (!cue) return;
      const add = (parentOf: HTMLElement, className: string, text: string) => {
        const part = addPart(parentOf, className, "span");
        part.textContent = text;
        return part;
      };
      if (cue.kind === "count") {
        const count = addPart(place, "card countdown");
        add(count, "countdown-number", String(cue.left));
        const row = add(count, "countdown-snacks", "");
        row.setAttribute("aria-hidden", "true");
        // The one that was just eaten is still seen for a moment.
        for (let i = 0; i < Math.min(COUNT, cue.left + 1); i++) add(row, i === cue.left ? "eaten" : "", snacks[i % snacks.length]!);
        return;
      }
      const card = addPart(place, `card new-stage is-${cue.change}`);
      add(card, "stage-number", cue.change === "last" ? "Last stage" : `Stage ${cue.number} of ${cue.of}`);
      add(card, "stage-what", describe(cue.step));
      add(card, "stage-joke", cue.joke);
    },
    remove: () => place.remove(),
  };
}
