// SPDX-License-Identifier: AGPL-3.0-or-later
import type { WorkoutRun } from "./workout-run.ts";
import type { WorkoutStep } from "./workout.ts";

// Counts down to each new stage of a training program, and tells what it is. The numbers are real, and the rest is nonsense.

const COUNT_S = 3;
const SHOWN_S = 5; // how long a new stage is announced
const SHORT_S = 8; // stages that are shorter come without a word: there would be no end to it

/** What a stage asks, compared to the one before it. */
export type Change = "first" | "again" | "harder" | "easier" | "same" | "free" | "own" | "last";

export type StageCue =
  | { kind: "count"; left: number }
  | { kind: "stage"; number: number; of: number; step: WorkoutStep; change: Change; joke: string };

const JOKES: Record<Change, readonly string[]> = {
  first: ["Legs, meet pedals. Pedals, legs.", "It was too late to turn back anyway.", "The sofa has been told not to wait."],
  again: ["Where were we? Ah yes, sweating.", "The pedals missed you.", "Nobody saw that. Carry on."],
  harder: ["Your legs have not been informed.", "This is where the snacks come in.", "Make a face. It helps.", "Uphill, but on purpose.", "Pretend a goose is behind you.", "The fan would like a raise.", "Breathing is still free."],
  easier: ["Phew. Act natural.", "You may stop making that face.", "Your legs send their thanks.", "Smile. Someone could be looking.", "Coast like a duck: calm on top.", "A fine moment to drink something."],
  same: ["Same again, but with more feeling.", "If it works, do not touch it.", "Spot the difference. There is none.", "Still you. Still pedalling. Lovely."],
  free: ["Off the leash! Mind the squirrels.", "Do as you like. We will not tell.", "The hills are in charge now."],
  own: ["You are the boss of you.", "Your pace. Your rules. Your sweat."],
  last: ["The very last one. Then snacks.", "After this you may lie on the floor.", "Last one! Say goodbye to the pedals."],
};

const SAME = 0.04; // of the power before it

/** Follows a training program. Ask `update` for each picture what there is to show. */
export class StageCues {
  private run: WorkoutRun;
  private random: () => number;
  private index: number | undefined;
  private wasWaiting = true;
  private saidAtS = 0;
  private said: StageCue | undefined;
  private lastJoke = "";

  constructor(run: WorkoutRun, random: () => number) {
    this.run = run;
    this.random = random;
  }

  /** The same object comes back as long as a stage is announced. */
  update(isPaused: boolean): StageCue | undefined {
    const { run } = this;
    if (isPaused || run.isDone || run.isWaiting) {
      this.wasWaiting = true;
      this.said = undefined;
      return isPaused || run.isDone || run.startsInS === undefined ? undefined : { kind: "count", left: Math.ceil(run.startsInS) };
    }
    const { index, leftS, step } = run.step;
    if (index !== this.index || this.wasWaiting) {
      this.said = step.durationS < SHORT_S ? undefined : this.announce(index);
      this.saidAtS = run.elapsedS;
      this.index = index;
      this.wasWaiting = false;
    }
    if (leftS <= COUNT_S && step.durationS >= SHORT_S) return { kind: "count", left: Math.max(1, Math.ceil(leftS)) };
    if (run.elapsedS - this.saidAtS >= SHOWN_S) this.said = undefined;
    return this.said;
  }

  private announce(index: number): StageCue {
    const { steps } = this.run.workout;
    const change = index === this.index ? "again" : this.changeAt(index);
    const jokes = JOKES[change].filter((joke) => joke !== this.lastJoke);
    this.lastJoke = jokes[Math.min(jokes.length - 1, Math.floor(this.random() * jokes.length))]!;
    return { kind: "stage", number: index + 1, of: steps.length, step: steps[index]!, change, joke: this.lastJoke };
  }

  private changeAt(index: number): Change {
    const { steps } = this.run.workout;
    const { power, isSteady } = steps[index]!;
    if (index === 0) return "first";
    if (index === steps.length - 1) return "last";
    if (!power) return isSteady ? "own" : "free";
    const before = steps[index - 1]!.power;
    if (!before) return "same";
    const [old, now] = [before, power].map((each) => {
      const { from, to } = this.run.watts(each);
      return (from + to) / 2;
    }) as [number, number];
    return now > old * (1 + SAME) ? "harder" : now < old * (1 - SAME) ? "easier" : "same";
  }
}
