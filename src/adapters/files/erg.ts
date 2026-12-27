// SPDX-License-Identifier: AGPL-3.0-or-later
import { WorkoutProblem, type Workout, type WorkoutStep } from "../../core/workout/workout.ts";
import type { ReadWorkout } from "./workout-file.ts";

/** Reads a training program in the ERG format (watts) or MRC format (percent of FTP): a list of times, with the power at each time. */
export function readErg(text: string): ReadWorkout {
  const inside = (part: string) => new RegExp(`\\[${part}\\]([\\s\\S]*?)\\[END ${part}\\]`, "i").exec(text)?.[1] ?? "";
  const header = inside("COURSE HEADER");
  const unit = /MINUTES\s+(WATTS|PERCENT|FTP)/i.exec(header)?.[1]?.toUpperCase();
  if (!unit) throw new WorkoutProblem("This file does not say whether it is in watts or percent. Try another format, such as ZWO.");
  const setting = (key: string) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(.*?)[ \\t]*$`, "im").exec(header)?.[1] || undefined;
  // If the file says for which FTP it was made, its watts can follow the rider's own FTP.
  const madeForW = Number.parseFloat(setting("FTP") ?? "");
  const scale = unit !== "WATTS" ? 100 : madeForW > 0 ? madeForW : undefined;

  const points = [...inside("COURSE DATA").matchAll(/^[ \t]*(\d+(?:\.\d+)?)[ \t]+(\d+(?:\.\d+)?)[ \t]*$/gm)]
    .map(([, minutes, power]) => ({ atS: Math.round(Number(minutes) * 60), power: Number(power) / (scale ?? 1) }));
  const steps: WorkoutStep[] = points.slice(1).flatMap(({ atS, power: to }, i) => {
    const { atS: startS, power: from } = points[i]!;
    return atS > startS ? [{ durationS: atS - startS, power: { from, to, ...(!scale && { isWatts: true as const }) } }] : []; // no time: a jump in power
  });
  const cues: Workout["cues"] = [...inside("COURSE TEXT").matchAll(/^[ \t]*(\d+(?:\.\d+)?)[ \t]+(.*?)(?:\t[ \t]*\d+)?[ \t]*$/gm)]
    .map(([, atS, words]) => ({ atS: Number(atS), text: words! })).filter((cue) => cue.text);
  return { name: setting("DESCRIPTION") ?? setting("FILE NAME")?.replace(/\.\w+$/, ""), steps, cues };
}
