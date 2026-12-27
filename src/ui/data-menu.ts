// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";
import { addPart } from "./ride-screen.ts";

/** What is in a file with saved data. */
export interface FoundData {
  name: string | undefined;
  riderKg: number | undefined;
  routes: number;
  workouts: number;
  /** Starts the game again when it is done. */
  load(): Promise<void>;
}

interface Actions {
  /** Absent on the first visit, when there is nothing to save yet. */
  save?: () => Promise<void>;
  read(file: File): Promise<FoundData>;
  /** Whether loading would end a ride or a connection. */
  isBusy(): boolean;
}

/** Lets the rider save everything in a file, and load it in another browser. Returns a function that goes back to the start of the menu. */
export function showDataMenu(parent: HTMLElement, { save, read, isBusy }: Actions): () => void {
  const body = addPart(parent, "data");
  const add = (parentOf: HTMLElement, tag: string, text = "", className = "") => {
    const part = addPart(parentOf, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  const addButton = (parentOf: HTMLElement, text: string, act: () => void, className = "") => {
    const button = add(parentOf, "button", text, className) as HTMLButtonElement;
    button.type = "button";
    button.addEventListener("click", act);
    return button;
  };
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".json,application/json" });

  const showStart = (message = "") => {
    body.replaceChildren();
    if (save) add(body, "p", "Going to ride on another computer, or in another browser? Save your data in a file, take the file with you, and load it there.");
    const text = add(body, "p", message, "message");
    text.setAttribute("role", "status");
    const buttons = add(body, "div", "", "stack");
    if (save) {
      addButton(buttons, "Save my data to a file", () => {
        save().then(() => (text.textContent = "Saved. The file is in your downloads folder."), (error: unknown) => (text.textContent = `Your data could not be saved: ${reasonOf(error)}`));
      }, "primary");
    }
    addButton(buttons, "Load my data from a file", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      text.textContent = "Reading the file…";
      read(file).then(showFound, (error: unknown) => (text.textContent = reasonOf(error)));
    };
    if (!save) return;
    const details = add(body, "details");
    add(details, "summary", "What is in the file?");
    const facts = add(details, "ul");
    for (const fact of [
      "Your name, weights, FTP and settings, your training programs, and the routes you added.",
      "Not the routes that come with the game, and not the maps: those are loaded again.",
      "The file is not locked. It shows your weight and where your routes are, so keep it to yourself.",
      "The game does not send it anywhere.",
    ]) add(facts, "li", fact);
  };

  const showFound = ({ name, riderKg, routes, workouts, load }: FoundData) => {
    body.replaceChildren();
    add(body, "p", "This file has:");
    const list = add(body, "ul");
    if (riderKg !== undefined) add(list, "li", `The settings of ${name ?? "a rider without a name"}, ${riderKg} kg`);
    add(list, "li", count(routes, "route"));
    add(list, "li", count(workouts, "training program"));
    if (save) add(body, "p", "Your name, weights and settings here are replaced by those in the file. The routes and training programs that you have here stay, and those in the file are added.");
    if (isBusy()) add(body, "p", "This ends your ride, and you will have to connect your sensors again.");
    const problem = add(body, "p", "", "message");
    const buttons = add(body, "div", "", "stack");
    const button = addButton(buttons, "Load this data", () => {
      button.disabled = true;
      load().catch((error: unknown) => {
        button.disabled = false;
        problem.textContent = `Your data could not be loaded: ${reasonOf(error)}`;
      });
    }, "primary");
    addButton(buttons, "Cancel", () => showStart());
  };

  showStart();
  return () => showStart();
}

const count = (many: number, thing: string) => `${many === 0 ? "No" : many} ${thing}${many === 1 ? "" : "s"}`;
