// SPDX-License-Identifier: AGPL-3.0-or-later
import { loadFoundGraphics, loadGraphics, saveFoundGraphics, saveGraphics } from "../adapters/storage/graphics-choice.ts";
import { type Graphics, type GraphicsChoice, GraphicsGuide } from "../core/graphics.ts";

interface View { setGraphics(level: Graphics): void; setSharpness(level: Graphics): void }

/** How much is drawn: what the rider chose, or the best that this computer can do. It belongs to the computer, and not to a rider. */
export class GraphicsLevel {
  readonly choice: GraphicsChoice = loadGraphics(localStorage);
  drawn: Graphics;
  /** The ride, once there is one. */
  view: View | undefined;
  /** Finds the best level for this computer, unless the rider chose one. */
  private guide: GraphicsGuide | undefined;
  private readonly trySaving: (save: () => void) => void;
  private readonly found: (level: Graphics) => void;

  /** `found` is told which level is drawn, when the game chooses it. */
  constructor(trySaving: (save: () => void) => void, found: (level: Graphics) => void) {
    this.trySaving = trySaving;
    this.found = found;
    if (this.choice === "automatic") this.guide = new GraphicsGuide(loadFoundGraphics(localStorage));
    this.drawn = this.choice === "automatic" ? this.guide!.level : this.choice;
  }

  choose(choice: GraphicsChoice): void {
    this.guide = choice === "automatic" ? new GraphicsGuide(this.drawn) : undefined;
    if (choice === "automatic") this.found(this.drawn);
    else {
      this.drawn = choice;
      this.view?.setGraphics(choice);
    }
    this.trySaving(() => saveGraphics(localStorage, choice));
  }

  /** Tells which level the game chose, if it does. */
  tell(): void {
    if (this.guide) this.found(this.guide.level);
  }

  /** Goes down as soon as the picture is not smooth. While somebody rides, only the sharpness changes, and the rest waits for a pause. */
  addPicture(pictureMs: number, standsStill: boolean, log: (line: string) => void): void {
    const { guide } = this;
    if (!guide) return;
    if (guide.add(pictureMs, standsStill)) {
      const { level } = guide;
      if (!standsStill) this.view?.setSharpness(level);
      this.found(level);
      log(`Graphics: ${level}`);
      this.trySaving(() => saveFoundGraphics(localStorage, level));
    }
    if (standsStill && this.drawn !== guide.level) this.view?.setGraphics((this.drawn = guide.level));
  }
}
