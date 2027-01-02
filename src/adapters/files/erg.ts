// SPDX-License-Identifier: AGPL-3.0-or-later
import { WorkoutProblem, type Workout, type WorkoutStep } from "../../core/workout/workout.ts";
import type { ReadWorkout } from "./workout-file.ts";

/** Reads a training program in the ERG format (watts) or MRC format (percent of FTP): a list of times, with the power at each time. */
export function readErg(text: string): ReadWorkout {
  const lines = text.split(/\r\n|\r|\n/).map((line) => line.trim());
  /** The lines of one part of the file, without the signs around it. */
  const inside = (part: string) => {
    const from = lines.findIndex((line) => line.toUpperCase() === `[${part}]`);
    const to = from < 0 ? -1 : lines.findIndex((line, i) => i > from && line.toUpperCase() === `[END ${part}]`);
    return to < 0 ? [] : lines.slice(from + 1, to);
  };
  const header = inside("COURSE HEADER");
  const unit = header.map((line) => /^MINUTES\s+(WATTS|PERCENT|FTP)/i.exec(line)?.[1]?.toUpperCase()).find(Boolean);
  if (!unit) throw new WorkoutProblem("This file does not say whether it is in watts or percent. Try another format, such as ZWO.");
  const settings = header.filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")).trim().toUpperCase(), line.slice(line.indexOf("=") + 1).trim()] as const);
  const setting = (key: string) => settings.find(([name]) => name === key)?.[1] || undefined;
  // If the file says for which FTP it was made, its watts can follow the rider's own FTP.
  const madeForW = Number.parseFloat(setting("FTP") ?? "");
  const scale = unit !== "WATTS" ? 100 : madeForW > 0 ? madeForW : undefined;

  const points = inside("COURSE DATA").flatMap((line) => { const found = /^(\d+(?:\.\d+)?)[ \t]+(\d+(?:\.\d+)?)$/.exec(line); return found ? [found] : []; })
    .map(([, minutes, power]) => ({ atS: Math.round(Number(minutes) * 60), power: Number(power) / (scale ?? 1) }));
  const steps: WorkoutStep[] = points.slice(1).flatMap(({ atS, power: to }, i) => {
    const { atS: startS, power: from } = points[i]!;
    return atS > startS ? [{ durationS: atS - startS, power: { from, to, ...(!scale && { isWatts: true as const }) } }] : []; // no time: a jump in power
  });
  const cues: Workout["cues"] = inside("COURSE TEXT").flatMap((line) => {
    const [, atS, words] = /^(\d+(?:\.\d+)?)[ \t]+(.*)$/.exec(line) ?? [];
    if (!atS || !words) return [];
    // After the last tab may be for how many seconds the text is shown.
    const lastTab = words.lastIndexOf("\t");
    const shown = lastTab >= 0 && /^ *\d+$/.test(words.slice(lastTab + 1)) ? words.slice(0, lastTab).trim() : words;
    return shown ? [{ atS: Number(atS), text: shown }] : [];
  });
  return { name: setting("DESCRIPTION") ?? setting("FILE NAME")?.replace(/\.\w+$/, ""), steps, cues };
}
