// SPDX-License-Identifier: AGPL-3.0-or-later
import { MOST_STEPS, WorkoutProblem, type Workout, type WorkoutStep } from "../../core/workout/workout.ts";
import { plain } from "./gpx.ts";
import type { ReadWorkout } from "./workout-file.ts";

const MOST_REPEATS = 200;

/** Without what is between comment signs. Like everything here, it goes through the text once: a damaged file must not keep the game busy. */
function withoutComments(text: string): string {
  const kept: string[] = [];
  for (let at = 0; ;) {
    const from = text.indexOf("<!--", at);
    const to = from < 0 ? -1 : text.indexOf("-->", from);
    if (to < 0) return kept.join("") + text.slice(at);
    kept.push(text.slice(at, from));
    at = to + 3;
  }
}

/** The tags from a place on, with what is in them, and where they start and end. A sign > between quotes does not end a tag. */
function* tagsOf(text: string): Generator<{ name: string; inTag: string; from: number; to: number }> {
  for (let from = text.indexOf("<"); from >= 0; ) {
    let quote = "";
    let to = from + 1;
    for (; to < text.length && (quote || text[to] !== ">"); to++) {
      const sign = text[to]!;
      if (quote ? sign === quote : sign === '"' || sign === "'") quote = quote ? "" : sign;
    }
    if (to >= text.length) return;
    const name = /^\/?\w*/.exec(text.slice(from + 1, to))![0];
    yield { name: name.toLowerCase(), inTag: text.slice(from + 1 + name.length, to), from, to: to + 1 };
    from = text.indexOf("<", to);
  }
}

/** Reads a training program in the ZWO format, which most training websites can export. Sizes and names in it are not always written the same way. */
export function readZwo(text: string): ReadWorkout {
  const clean = withoutComments(text);
  const tags = [...tagsOf(clean)];
  const places = (tag: string) => {
    const first = tags.findIndex(({ name }) => name === tag);
    const last = first < 0 ? -1 : tags.findIndex(({ name }, i) => i > first && name === `/${tag}`);
    return last < 0 ? undefined : { first, last };
  };
  const inside = (tag: string) => {
    const found = places(tag);
    return found && clean.slice(tags[found.first]!.to, tags[found.last]!.from);
  };
  if (/run/i.test(inside("sporttype") ?? "") || /distance/i.test(inside("durationtype") ?? "")) throw new WorkoutProblem("This program is for running. Only cycling programs work here.");

  const steps: WorkoutStep[] = [];
  const cues: Workout["cues"] = [];
  let startS = 0; // of the part that is being read
  let endS = 0;
  const program = places("workout");
  for (const { name: kind, inTag } of program ? tags.slice(program.first + 1, program.last) : []) {
    if (!/^\w/.test(kind)) continue; // the end of a tag
    const attributes = new Map([...inTag.matchAll(/(?<![\w:])([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [key!.toLowerCase(), a ?? b ?? ""]));
    const number = (key: string) => {
      const value = Number.parseFloat(attributes.get(key) ?? "");
      return Number.isFinite(value) ? value : undefined;
    };
    if (kind === "textevent") {
      const message = plain(attributes.get("message") ?? "");
      if (message) cues.push({ atS: startS + Math.max(0, number("timeoffset") ?? 0), text: message });
      continue;
    }
    startS = endS;
    const addStep = (durationS: number | undefined, from: number | undefined, to = from, cadenceRpm = number("cadence") ?? middle(number("cadencelow"), number("cadencehigh"))) => {
      const wholeS = Math.round(durationS ?? 0);
      if (wholeS < 1) return;
      if (steps.length === MOST_STEPS) throw new WorkoutProblem("This training program has too many steps.");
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
  return { name: name && (plain(name) || undefined), steps, cues: cues.sort((a, b) => a.atS - b.atS) };
}

const middle = (low: number | undefined, high: number | undefined) => (low === undefined || high === undefined ? low ?? high : (low + high) / 2);
