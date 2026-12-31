// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { StageCues, type StageCue } from "../src/core/workout/stage-cues.ts";
import { WorkoutRun } from "../src/core/workout/workout-run.ts";
import type { WorkoutStep } from "../src/core/workout/workout.ts";

const at = (watts: number, durationS = 20): WorkoutStep => ({ durationS, power: { from: watts, to: watts, isWatts: true } });

function ride(steps: WorkoutStep[], seconds: number, pedals: (second: number) => boolean = () => true) {
  const run = new WorkoutRun({ id: "a", name: "A", steps, cues: [] });
  const cues = new StageCues(run, () => 0.5);
  const seen: string[] = [];
  let last: StageCue | undefined;
  for (let i = 0; i < seconds * 10; i++) {
    run.advance(0.1, { powerW: pedals(i / 10) ? 150 : 0, cadenceRpm: undefined });
    const cue = cues.update(false);
    const text = !cue ? "" : cue.kind === "count" ? String(cue.left) : `${cue.number} ${cue.change}`;
    if (text && text !== seen.at(-1)) seen.push(text);
    last = cue;
  }
  return { seen, last, run, cues };
}

test("it counts down three seconds to the start, to each stage and to the end", () => {
  const steps = [at(100), at(200), at(100), at(101), { durationS: 20 }, { durationS: 20, isSteady: true as const }, at(100)];
  const count = ["3", "2", "1"];
  expect(ride(steps, 150).seen).toEqual([...count, "1 first", ...count, "2 harder", ...count, "3 easier", ...count, "4 same", ...count, "5 free", ...count, "6 own", ...count, "7 last", ...count]);
});

test("after standing still it counts down again, and goes on with the same stage", () => {
  const { seen } = ride([at(100, 60), at(200)], 30, (second) => second < 10 || second > 20);
  expect(seen).toEqual(["3", "2", "1", "1 first", "3", "2", "1", "1 again"]);
});

test("very short stages come without a word", () => {
  expect(ride([at(100), at(200, 5), at(100, 5), at(200)], 40).seen).toEqual(["3", "2", "1", "1 first", "3", "2", "1", "4 last"]);
});

test("a stage is announced for a few seconds, and nothing is shown during a pause", () => {
  expect(ride([at(100)], 5).last).toMatchObject({ kind: "stage", of: 1 });
  const { last, cues } = ride([at(100, 60)], 12);
  expect(last).toBeUndefined();
  expect(cues.update(true)).toBeUndefined();
});
