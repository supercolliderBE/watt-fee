// SPDX-License-Identifier: AGPL-3.0-or-later
import { saveFile } from "./save-file.ts";

const MAX_LINES = 100_000; // more than 2 hours

/** Everything that happened since the page was opened. It stays in memory until the rider saves it. */
export class SessionLog {
  readonly lines: string[] = [];

  add(line: string): void {
    this.lines.push(`${new Date().toISOString()} ${line}`);
    if (this.lines.length > MAX_LINES) this.lines.shift();
  }

  /** Saves it as a file in the rider's downloads folder. */
  save(): void {
    saveFile(`watt-fee-log-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.txt`, this.lines.join("\n") + "\n", "text/plain");
  }
}
