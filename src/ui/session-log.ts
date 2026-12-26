// SPDX-License-Identifier: AGPL-3.0-or-later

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
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([this.lines.join("\n") + "\n"], { type: "text/plain" }));
    link.download = `watt-fee-log-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
}
