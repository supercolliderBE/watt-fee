// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";
import { addPart } from "./ride-screen.ts";

/** What is in a file with saved data. */
export interface FoundData {
  name: string | undefined;
  riderKg: number;
  routes: number;
  workouts: number;
  rides: number;
  /** The names of the riders in this browser that have nothing to do with the file. */
  others: string[];
  /** Adds the rider of the file. This and `update` start the game again when they are done. */
  add(): Promise<void>;
  /** Present if the same rider is already here. */
  update?: { name: string; load(): Promise<void> };
}

interface Actions {
  /** Absent while nobody is riding yet. */
  save?: () => Promise<void>;
  read(file: File): Promise<FoundData>;
  /** Whether loading would end a ride or a connection. */
  isBusy(): boolean;
}

/** Lets the rider save everything in a file, and load it in another browser. Returns a function that goes back to the start of the menu. */
export function showDataMenu(parent: HTMLElement, { save, read, isBusy }: Actions): () => void {
  const body = addPart(parent, "data upload");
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
    if (save) add(body, "p", "Riding on another computer, or in Safari or Firefox? Take your profile, routes, training programs and rides with you in a file.");
    const text = add(body, "p", message, "message");
    text.setAttribute("role", "status");
    const buttons = add(body, "div", "", "stack");
    if (save) {
      addButton(buttons, "Save my profile to a file", () => {
        save().then(() => (text.textContent = "Saved. The file is in your downloads folder."), (error: unknown) => (text.textContent = `Your data could not be saved: ${reasonOf(error)}`));
      }, "primary");
    }
    addButton(buttons, "Load a profile from a file", () => picker.click());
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
      "Your name, weights, FTP and settings, your training programs, the routes you added, and all your rides.",
      "For Garmin or Strava you need another file: save a ride under My rides.",
      "Not the routes that come with the game, and not the maps: those are loaded again.",
      "The file is not locked. It shows your weight, your heart rate and where your routes are, so keep it to yourself.",
      "The game does not send it anywhere.",
    ]) add(facts, "li", fact);
  };

  const showFound = ({ name, riderKg, routes, workouts, rides, others, add: addRider, update }: FoundData) => {
    body.replaceChildren();
    add(body, "p", "This file has:");
    const list = add(body, "ul");
    add(list, "li", `The settings of ${name ?? "a rider without a name"}, ${riderKg} kg`);
    add(list, "li", count(routes, "route"));
    add(list, "li", count(workouts, "training program"));
    add(list, "li", count(rides, "ride"));
    if (update) add(body, "p", `${update.name} already rides here. Updating replaces their name, weights and settings by those in the file. Their routes, training programs and rides stay, and those in the file are added.`);
    if (others.length > 0) add(body, "p", `Nothing changes for ${others.join(", ")}.`);
    if (isBusy()) add(body, "p", "This ends your ride, and you will have to connect your sensors again.");
    const problem = add(body, "p", "", "message");
    const buttons = add(body, "div", "", "stack");
    const addLoad = (text: string, load: () => Promise<void>, className?: string) => addButton(buttons, text, () => {
      const all = buttons.querySelectorAll("button");
      for (const button of all) button.disabled = true;
      load().catch((error: unknown) => {
        for (const button of all) button.disabled = false;
        problem.textContent = `Your data could not be loaded: ${reasonOf(error)}`;
      });
    }, className);
    if (update) addLoad(`Update ${update.name}`, update.load, "primary");
    addLoad(update ? "Add as a separate rider" : others.length > 0 ? "Add this rider" : "Load this profile", addRider, update ? undefined : "primary");
    addButton(buttons, "Cancel", () => showStart());
  };

  showStart();
  return () => showStart();
}

const count = (many: number, thing: string) => `${many === 0 ? "No" : many} ${thing}${many === 1 ? "" : "s"}`;
