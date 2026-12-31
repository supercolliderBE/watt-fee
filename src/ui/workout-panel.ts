// SPDX-License-Identifier: AGPL-3.0-or-later
import { INTENSITY, type WorkoutRun } from "../core/workout/workout-run.ts";
import type { WorkoutStep } from "../core/workout/workout.ts";
import { addNumber, addPart, clock, UNKNOWN } from "./ride-screen.ts";
import { workoutGraph } from "./workout-graph.ts";

const CLOSE_W = 10; // near enough to the target

/** Such as "3:00 at 200 W". */
export function describeStep(run: WorkoutRun, { durationS, power, isSteady }: WorkoutStep): string {
  if (!power) return `${clock(durationS)} ${isSteady ? "at your own pace" : "free, on the hills"}`;
  const { from, to } = run.watts(power);
  return `${clock(durationS)} at ${from === to ? from : `${from} to ${to}`} W`;
}

/** Shows a training program during a ride, below the numbers in `parent`. `stopTest` is for an FTP test, which cannot be made easier. Returns functions that update it and take it away. */
export function showWorkoutPanel(parent: HTMLElement, run: WorkoutRun, ftpW: number | undefined, stopTest?: () => void) {
  const panel = addPart(parent, "program");
  const heading = addPart(panel, "program-heading");
  addPart(heading, "program-name", "b").textContent = run.workout.name;
  const count = addPart(heading, "soft", "span");
  const now = addPart(panel, "body");
  const target = addNumber(now, "W", { label: "Target", kind: "tile target" });
  const left = addNumber(now, "", { label: "Time left", kind: "tile" });
  const status = addPart(panel, "status");
  const graph = addPart(panel, "plan");
  graph.innerHTML = `${workoutGraph(run.workout, ftpW)}<div class="mark"></div>`;
  const steps = [...graph.querySelectorAll("polygon")];
  const mark = graph.querySelector<HTMLElement>(".mark")!;
  const upcoming = addPart(panel, "upcoming");
  const buttons = addPart(panel, "program-buttons");
  const add = (parentOf: HTMLElement, text: string, label: string, act: () => void) => {
    const button = document.createElement("button");
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", act);
    parentOf.append(button);
  };
  let intensity: HTMLElement | undefined;
  if (stopTest) {
    buttons.classList.add("single");
    add(buttons, "Stop the test", "Stop the test", stopTest);
  } else {
    const harder = addPart(buttons, "harder");
    add(harder, "−", "Easier", () => (run.intensity -= INTENSITY.step));
    intensity = addPart(harder, "intensity", "span");
    add(harder, "+", "Harder", () => (run.intensity += INTENSITY.step));
    add(buttons, "Skip step", "Skip this step", () => run.skipStep());
  }

  const show = (part: HTMLElement, text: string) => {
    if (part.textContent !== text) part.textContent = text;
  };
  let shownIndex = -1;

  return {
    /** `powerW` is what the rider does now, and `note` is something to read when there is no target. */
    update({ powerW, isPaused, note }: { powerW: number | undefined; isPaused: boolean; note?: string | undefined }): void {
      const { index, leftS, step, next } = run.step;
      const { targetW } = run;
      target(targetW === undefined ? UNKNOWN : String(targetW));
      left(clock(Math.ceil(leftS)));
      show(count, `${index + 1} of ${run.workout.steps.length}`);
      const isWaiting = isPaused || run.isWaiting;
      const offW = targetW === undefined || powerW === undefined ? undefined : Math.round(powerW) - targetW;
      const isOn = offW !== undefined && Math.abs(offW) <= CLOSE_W;
      const effort = targetW === undefined ? note ?? (step.isSteady ? "At your own pace" : "Free: the hills decide") : offW === undefined ? "" : isOn ? "✓ On target" : offW < 0 ? `▲ ${-offW} W more` : `▼ ${offW} W less`;
      show(status, isPaused ? "Paused"
        : run.isWaiting ? (run.elapsedS > 0 ? "Pedal to go on" : "Pedal to start")
        : run.cue ?? [effort, step.cadenceRpm && `aim for ${step.cadenceRpm} rpm`].filter(Boolean).join(" · "));
      status.classList.toggle("on", isOn && !isWaiting && !run.cue);
      show(upcoming, next ? `Next: ${describeStep(run, next)}` : "Last step");
      if (index !== shownIndex) {
        shownIndex = index;
        steps.forEach((shape, i) => shape.setAttribute("class", i < index ? "done" : i === index ? "current" : ""));
      }
      mark.style.left = `${(run.elapsedS / run.durationS) * 100}%`;
      if (intensity) show(intensity, `${Math.round(run.intensity * 100)} %`);
    },
    remove: () => panel.remove(),
  };
}
