// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIMITS } from "../core/trainer.ts";
import { durationOf, FTP_W, LONGEST_WORKOUT_NAME, WorkoutProblem, type Workout } from "../core/workout/workout.ts";
import { reasonOf } from "./connect-error.ts";
import { addPart, clock } from "./ride-screen.ts";
import { workoutGraph } from "./workout-graph.ts";

interface Actions {
  /** Makes a program of a file. Saves nothing yet. */
  read(file: File): Promise<Workout>;
  save(workout: Workout): void;
  remove(workout: Workout): void;
  ftpW(): number | undefined;
  /** The program that the rider is doing. */
  current(): Workout | undefined;
  start(workout: Workout, ftpW: number): void;
  stop(): void;
  chooseRoute(): void;
}

/** Lets the rider add, choose and stop training programs. Returns a function that goes back to the list. */
export function showWorkoutMenu(panel: HTMLElement, own: Workout[], routeName: string, actions: Actions): () => void {
  const body = addPart(panel, "");
  const add = (parent: HTMLElement, tag: string, text = "", className = "") => {
    const part = addPart(parent, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".zwo" });

  const describe = (parent: HTMLElement, workout: Workout) => {
    add(parent, "b", workout.name);
    add(parent, "span", [`${clock(durationOf(workout))}`, `${workout.steps.length} steps`, workout === actions.current() ? "You are doing this" : ""].filter(Boolean).join(" · "));
    add(parent, "div").innerHTML = workoutGraph(workout);
  };

  const showList = (message = "") => {
    body.replaceChildren();
    const text = add(body, "p", message, "message");
    const upload = add(body, "section", "", "upload");
    add(upload, "button", "Add a training program (ZWO file)", "primary").addEventListener("click", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      actions.read(file).then((workout) => {
        actions.save(workout);
        own.push(workout);
        showWorkout(workout);
      }).catch((error: unknown) => (text.textContent = error instanceof WorkoutProblem ? error.message : `This file could not be used: ${reasonOf(error)}`));
    };
    add(upload, "p", "Your programs stay on this computer. They are not uploaded or shared.", "privacy");
    const help = add(upload, "details");
    add(help, "summary", "Where do I get a ZWO file?");
    const places = add(help, "ul");
    add(places, "li", "Intervals.icu: open a planned workout, click Download and choose ZWO, the format of Zwift.");
    add(places, "li", "Many other training websites can also export for Zwift.");
    if (own.length === 0) add(body, "p", "You have no training programs yet. In a program, the trainer holds the planned power for you, and the hills are only scenery.");
    const list = add(body, "div", "", "stack");
    for (const workout of own.toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))) {
      const item = add(list, "button", "", "choice");
      item.setAttribute("aria-current", String(workout === actions.current()));
      describe(item, workout);
      item.addEventListener("click", () => showWorkout(workout));
    }
  };

  const showWorkout = (workout: Workout) => {
    body.replaceChildren();
    describe(add(body, "div", "", "choice"), workout);
    const isCurrent = workout === actions.current();
    const buttons = document.createElement("div");
    buttons.className = "stack";
    if (isCurrent) {
      add(buttons, "button", "Stop this program", "primary").addEventListener("click", () => {
        actions.stop();
        showWorkout(workout);
      });
    } else {
      const label = add(body, "label", "Your FTP in watts", "name");
      const ftp = add(label, "input") as HTMLInputElement;
      Object.assign(ftp, { type: "number", min: FTP_W.min, max: FTP_W.max, step: 1, required: true, value: String(actions.ftpW() ?? "") });
      add(body, "p", "FTP is the power you can hold for about an hour. Every step is a part of it, so use the same number as on your training website.", "privacy");
      const limit = add(body, "p", "", "message");
      const highest = Math.max(...workout.steps.map(({ power }) => (power ? Math.max(power.from, power.to) : 0)));
      const showLimit = () => (limit.textContent = highest * ftp.valueAsNumber > LIMITS.powerW.max ? `Some steps are above ${LIMITS.powerW.max} W. For safety, the game goes no higher than that.` : "");
      ftp.addEventListener("input", showLimit);
      showLimit();
      if (workout.steps.some(({ power }) => !power)) add(body, "p", "Some steps have no power in them. There the hills decide.");
      const start = (then?: () => void) => {
        if (!ftp.reportValidity()) return;
        actions.start(workout, ftp.valueAsNumber);
        then?.();
      };
      add(buttons, "button", `Start on ${routeName}`, "primary").addEventListener("click", () => start());
      add(buttons, "button", "Choose another route for it").addEventListener("click", () => start(actions.chooseRoute));
    }
    body.append(buttons);
    add(buttons, "button", "Delete this program").addEventListener("click", () => showDelete(workout));
    add(buttons, "button", "All programs").addEventListener("click", () => showList());
  };

  const showDelete = (workout: Workout) => {
    body.replaceChildren();
    add(body, "p", `Delete “${workout.name}”? This cannot be undone, but you can add the file again.`);
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, delete it").addEventListener("click", () => {
      try {
        actions.remove(workout);
        own.splice(own.indexOf(workout), 1);
        showList();
      } catch (error) {
        showList(`The program could not be deleted: ${reasonOf(error)}`);
      }
    });
    add(buttons, "button", "No, keep it").addEventListener("click", () => showWorkout(workout));
  };

  return () => {
    const current = actions.current();
    if (current) showWorkout(current);
    else showList();
  };
}

export const cleanWorkoutName = (name: string) => name.trim().slice(0, LONGEST_WORKOUT_NAME) || "Training program";
