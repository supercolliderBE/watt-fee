// SPDX-License-Identifier: AGPL-3.0-or-later
import { isWorkout, WorkoutProblem, type Workout, type WorkoutStep } from "../../core/workout/workout.ts";
import { plain } from "./gpx.ts";

export const LARGEST_WORKOUT_BYTES = 2_000_000;
const MOST_REPEATS = 200;

/** Reads a training program in the ZWO format, which most training websites can export. Sizes and names in it are not always written the same way. */
export function readZwo(text: string): Omit<Workout, "id" | "name"> & { name: string | undefined } {
  const clean = text.replace(/<!--[\s\S]*?-->/g, "");
  if (!/<workout_file[\s>]/i.test(clean)) throw new WorkoutProblem("This is not a ZWO file. Download the training program again, and choose ZWO (Zwift) as the format.");
  const inside = (tag: string) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(clean)?.[1];
  if (/run/i.test(inside("sportType") ?? "") || /distance/i.test(inside("durationType") ?? "")) throw new WorkoutProblem("This program is for running. Only cycling programs work here.");

  const steps: WorkoutStep[] = [];
  const cues: Workout["cues"] = [];
  let startS = 0; // of the part that is being read
  let endS = 0;
  for (const [, tag, inTag] of (inside("workout") ?? "").matchAll(/<(\w+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const attributes = new Map([...inTag!.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [key!.toLowerCase(), a ?? b ?? ""]));
    const number = (key: string) => {
      const value = Number.parseFloat(attributes.get(key) ?? "");
      return Number.isFinite(value) ? value : undefined;
    };
    const kind = tag!.toLowerCase();
    if (kind === "textevent") {
      const message = plain(attributes.get("message") ?? "");
      if (message) cues.push({ atS: startS + Math.max(0, number("timeoffset") ?? 0), text: message });
      continue;
    }
    startS = endS;
    const addStep = (durationS: number | undefined, from: number | undefined, to = from, cadenceRpm = number("cadence") ?? middle(number("cadencelow"), number("cadencehigh"))) => {
      const wholeS = Math.round(durationS ?? 0);
      if (wholeS < 1) return;
      steps.push({ durationS: wholeS, ...(from !== undefined && to !== undefined && { power: { from, to } }), ...(cadenceRpm && { cadenceRpm: Math.round(cadenceRpm) }) });
      endS += wholeS;
    };
    const [low, high] = [number("powerlow"), number("powerhigh")];
    const steady = number("power") ?? middle(low, high);
    if (kind === "intervalst") {
      const repeats = Math.min(MOST_REPEATS, Math.round(number("repeat") ?? 1));
      for (let i = 0; i < repeats; i++) {
        addStep(number("onduration"), number("onpower") ?? middle(number("poweronlow"), number("poweronhigh")));
        addStep(number("offduration"), number("offpower") ?? middle(number("powerofflow"), number("poweroffhigh")), undefined, number("cadenceresting"));
      }
    } else if (kind === "cooldown" && low !== undefined && high !== undefined) {
      addStep(number("duration"), Math.max(low, high), Math.min(low, high)); // some programs write these the other way round
    } else if (kind === "warmup" || kind === "ramp") {
      addStep(number("duration"), low ?? steady, high ?? steady);
    } else {
      addStep(number("duration"), steady); // no power: a free part
    }
  }
  const name = inside("name");
  const made = { name: name && (plain(name) || undefined), steps, cues: cues.sort((a, b) => a.atS - b.atS) };
  if (steps.length === 0) throw new WorkoutProblem("There are no steps in this training program.");
  if (!isWorkout({ ...made, id: "", name: "" })) throw new WorkoutProblem("This training program is too long, or has impossible values in it.");
  return made;
}

const middle = (low: number | undefined, high: number | undefined) => (low === undefined || high === undefined ? low ?? high : (low + high) / 2);
