// SPDX-License-Identifier: AGPL-3.0-or-later
import { INTENSITY, type WorkoutRun } from "../core/workout/workout-run.ts";
import type { WorkoutStep } from "../core/workout/workout.ts";
import { addNumber, addPart, clock } from "./ride-screen.ts";
import { workoutGraph } from "./workout-graph.ts";

/** Shows a training program during a ride. Returns functions that update it and take it away. */
export function showWorkoutPanel(root: HTMLElement, run: WorkoutRun, ftpW: number | undefined) {
  const panel = addPart(root, "card program");
  addPart(panel, "program-name").textContent = run.workout.name;
  const now = addPart(panel, "now");
  const target = addNumber(now, "W", { label: "Target", kind: "target" });
  const left = addNumber(now, "", { label: "Time left" });
  const lines = [addPart(panel, "line"), addPart(panel, "line soft")];
  const graph = addPart(panel, "plan");
  graph.innerHTML = `${workoutGraph(run.workout, ftpW)}<div class="mark"></div>`;
  const mark = graph.querySelector<HTMLElement>(".mark")!;
  const buttons = addPart(panel, "program-buttons");
  const add = (text: string, label: string, act: () => void) => {
    const button = document.createElement("button");
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", act);
    buttons.append(button);
  };
  add("−", "Easier", () => (run.intensity -= INTENSITY.step));
  const intensity = addPart(buttons, "intensity", "span");
  add("+", "Harder", () => (run.intensity += INTENSITY.step));
  add("Skip step", "Skip this step", () => run.skipStep());

  const describe = ({ durationS, power }: WorkoutStep) => {
    if (!power) return `${clock(durationS)} free, on the hills`;
    const { from, to } = run.watts(power);
    return `${clock(durationS)} at ${from === to ? from : `${from} to ${to}`} W`;
  };

  return {
    /** `isHeld` tells whether the trainer sets the power. If not, the rider has to follow the program. */
    update({ isHeld, isPaused }: { isHeld: boolean; isPaused: boolean }): void {
      const { index, leftS, step, next } = run.step;
      target(run.targetW === undefined ? "–" : String(run.targetW));
      left(clock(Math.ceil(leftS)));
      const status = isPaused ? "Paused"
        : run.isWaiting ? (run.elapsedS > 0 ? "Waiting: pedal to go on" : "Pedal to start the program")
        : run.cue ?? [`Step ${index + 1} of ${run.workout.steps.length}`, step.cadenceRpm && `pedal at ${step.cadenceRpm} rpm`, !step.power ? "free" : !isHeld && "hold it yourself"].filter(Boolean).join(" · ");
      const texts = [status, next ? `Next: ${describe(next)}` : "Last step"];
      lines.forEach((line, i) => line.textContent !== texts[i] && (line.textContent = texts[i]!));
      mark.style.left = `${(run.elapsedS / run.durationS) * 100}%`;
      const percent = `${Math.round(run.intensity * 100)} %`;
      if (intensity.textContent !== percent) intensity.textContent = percent;
    },
    remove: () => panel.remove(),
  };
}
