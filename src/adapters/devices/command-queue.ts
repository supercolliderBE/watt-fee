// SPDX-License-Identifier: AGPL-3.0-or-later

const TIMEOUT_MS = 3000;

interface Command {
  type: string;
  write: () => Promise<void>;
  minIntervalMs: number;
  resolve: () => void;
  reject: (error: Error) => void;
}

/** Sends commands to a trainer one at a time (SPEC.md 3.4). */
export class CommandQueue {
  private waiting: Command[] = [];
  private busy = false;
  private lastSent = new Map<string, number>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Replaces a waiting command of the same type, so only the newest is sent.
   * `minIntervalMs` is the least time since the previous command of this type.
   */
  send(type: string, write: () => Promise<void>, minIntervalMs = 0): Promise<void> {
    return new Promise((resolve, reject) => {
      const command = { type, write, minIntervalMs, resolve, reject };
      const older = this.waiting.findIndex((c) => c.type === type);
      if (older >= 0) this.waiting.splice(older, 1, command)[0]!.resolve();
      else this.waiting.push(command);
      this.next();
    });
  }

  /** Drops everything that is waiting, for when the connection is gone. */
  clear(): void {
    clearTimeout(this.timer);
    this.lastSent.clear();
    for (const command of this.waiting.splice(0)) command.reject(new Error("The connection was lost."));
  }

  private next(): void {
    clearTimeout(this.timer);
    const command = this.waiting[0];
    if (this.busy || !command) return;

    const wait = (this.lastSent.get(command.type) ?? -Infinity) + command.minIntervalMs - performance.now();
    if (wait > 0) {
      this.timer = setTimeout(() => this.next(), wait);
      return;
    }
    this.waiting.shift();
    this.busy = true;
    this.lastSent.set(command.type, performance.now());
    withTimeout(command.write()).then(command.resolve, command.reject).finally(() => {
      this.busy = false;
      this.next();
    });
  }
}

function withTimeout(work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The trainer did not answer within 3 seconds.")), TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
