// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIMITS } from "../core/trainer.ts";

export type SimCommand =
  | { type: "gradient" | "power"; value: number }
  | { type: "release" | "quit" }
  | { type: "error"; message: string };

/** Reads a typed command, such as "g 5" or "p 200". */
export function parseCommand(text: string): SimCommand {
  const input = text.trim().toLowerCase();
  if (input === "r") return { type: "release" };
  if (input === "q") return { type: "quit" };

  const match = /^([gp])\s*([+-]?\d+(?:[.,]\d+)?)$/.exec(input);
  if (!match) return { type: "error", message: `"${text.trim()}" is not a command. Try g 5, p 200, r or q.` };

  const value = Number(match[2]!.replace(",", "."));
  const isGradient = match[1] === "g";
  const { min, max } = isGradient ? LIMITS.gradientPercent : LIMITS.powerW;
  if (value < min || value > max) {
    const what = isGradient ? "Gradient" : "Target power";
    return { type: "error", message: `${what} must be from ${min} to ${max}.` };
  }
  return { type: isGradient ? "gradient" : "power", value };
}
