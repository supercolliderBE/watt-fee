// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RouteSummary } from "../core/route/collection.ts";
import { highestFtp } from "../core/workout/ftp-test.ts";
import { durationOf, type Workout } from "../core/workout/workout.ts";
import { HEALTH } from "./health.ts";
import { addPart, clock } from "./ride-screen.ts";
import { describe } from "./route-menu.ts";
import { workoutGraph } from "./workout-graph.ts";

interface Actions {
  /** Absent if this browser has no Bluetooth. */
  openSensors: (() => void) | undefined;
  /** Rides without sensors, or stops doing that. */
  setPretend(isPretend: boolean): void;
  openRoutes(): void;
  openWorkouts(): void;
  /** Rides without a training program after all. */
  removeWorkout(): void;
  /** Goes to the ride. If it fails, the page stays, with the message of the error. */
  ride(): Promise<void>;
}

export interface LobbyState {
  /** The names of the sensors that are connected. */
  sensors: string[];
  isPretend: boolean;
  route: RouteSummary & { country?: string | undefined };
  workout: Workout | undefined;
  ftpW: number | undefined;
  /** What comes next in the training that the rider follows. */
  nextRide: string | undefined;
  /** How much of the land around the route has loaded, from 0 to 1. Absent before that starts. */
  landPart: number | undefined;
  isLandMissing: boolean;
}

const BASICS = [
  ["Start pedalling", "The ride and its clock start when you do. The harder you pedal, the faster you go."],
  ["Feel the hills", "With a smart trainer, climbs get heavier. Too heavy? Lower Hill feel in the ride settings, the button with the sliders."],
  ["Pause and Release", "Pause stops the clock. Release makes the trainer easy at once."],
  ["Finish when you like", "Your ride is kept by itself, also halfway. You find it in Menu, under My rides."],
];

/** The page before a ride: connect sensors, choose a route and maybe a training program, and go. Returns functions that update it and take it away. */
export function showLobby(root: HTMLElement, name: string, actions: Actions): { update(state: LobbyState): void; close(): void } {
  const page = addPart(root, "lobby", "main");
  const add = (parent: HTMLElement, tag: string, text = "", className = "") => {
    const part = addPart(parent, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  const inside = add(page, "div", "", "lobby-inside");
  add(inside, "h1", name ? `Ready to ride, ${name}?` : "Ready to ride?");
  add(inside, "p", "Set up your ride here. Nothing starts until you click Ride.", "lead");

  const cards = add(inside, "div", "", "lobby-cards");
  const card = (title: string, about: string) => {
    const box = add(cards, "section", "", "lobby-card");
    add(box, "h2", title);
    add(box, "p", about, "about");
    return { content: add(box, "div", "", "content"), buttons: add(box, "div", "", "stack") };
  };
  const button = (parent: HTMLElement, text: string, act: () => void) => {
    const made = add(parent, "button", text) as HTMLButtonElement;
    made.addEventListener("click", act);
    return made;
  };
  const sensors = card("1. Sensors", actions.openSensors ? "Turn the pedals to wake your trainer, and close other cycling apps." : "This browser cannot connect to sensors. Chrome and Edge on a computer can, and so can the app.");
  const connect = actions.openSensors && button(sensors.buttons, "Connect sensors", actions.openSensors);
  let isPretend = false;
  const pretend = button(sensors.buttons, "", () => actions.setPretend(!isPretend));
  const route = card("2. Route", "A climb, a coast, a volcano, or a ride of your own.");
  const land = add(route.content.parentElement!, "p", "", "about land");
  route.buttons.before(land);
  button(route.buttons, "Choose another route", actions.openRoutes);
  const training = card("3. Training", "Not needed: you can also just ride.");
  const choose = button(training.buttons, "", actions.openWorkouts);
  const remove = button(training.buttons, "Ride without a program", actions.removeWorkout);

  const start = add(inside, "div", "", "lobby-start");
  const problem = add(start, "p", "", "warning");
  problem.setAttribute("role", "alert");
  const go = button(start, "Ride", () => {
    problem.textContent = "";
    go.disabled = true;
    actions.ride().catch((error: unknown) => {
      problem.textContent = error instanceof Error ? error.message : String(error);
      go.disabled = false;
    });
  });
  go.className = "primary";
  const hint = add(start, "p", "", "about");

  const basics = add(inside, "ul", "", "basics");
  for (const [title, text] of BASICS) {
    const item = add(basics, "li");
    add(item, "b", title);
    add(item, "span", text);
  }
  const health = add(inside, "section", "", "health");
  add(health, "p").append(add(health, "b", "Listen to your body. "), HEALTH.short);
  const more = add(health, "details");
  add(more, "summary", "Read this before your first ride");
  for (const text of [HEALTH.training, HEALTH.stop, HEALTH.own]) add(more, "p", text);

  let before = "";
  return {
    update(state) {
      const { landPart = 0, isLandMissing } = state;
      const isReady = landPart === 1 && !isLandMissing;
      // Going does not have to wait for it: the rest loads after a click on Ride.
      const about = isReady ? "The land is ready" : isLandMissing ? "The land could not be loaded yet. Trying it again soon." : `Loading the land: ${Math.floor(landPart * 100)} %`;
      if (land.textContent !== about) land.textContent = about;
      land.classList.toggle("ready", isReady);
      const now = JSON.stringify([state.sensors, state.isPretend, state.route.id, state.workout?.id, state.ftpW, state.nextRide]);
      if (now === before) return; // so that nothing is drawn again below the mouse
      before = now;
      isPretend = state.isPretend;
      const isConnected = state.sensors.length > 0;
      sensors.content.replaceChildren();
      for (const sensor of state.sensors) add(sensors.content, "p", sensor, "ready");
      if (isPretend) add(sensors.content, "p", "A pretend trainer. You steer the power with the arrow keys.", "ready");
      if (connect) {
        connect.textContent = isConnected ? "Sensors" : "Connect sensors";
        connect.classList.toggle("primary", !isConnected && !isPretend);
      }
      pretend.hidden = isConnected;
      pretend.textContent = isPretend ? "Stop pretending" : "Try without any sensors";
      hint.textContent = isConnected || isPretend ? "" : "No sensors yet? You can also connect them during the ride.";

      route.content.replaceChildren();
      describe(add(route.content, "div", "", "choice"), state.route, state.route.country ?? "");

      training.content.replaceChildren();
      const { workout } = state;
      if (workout) {
        const chosen = add(training.content, "div", "", "choice");
        add(chosen, "b", workout.name);
        add(chosen, "span", `${clock(durationOf(workout))} · ${workout.steps.length} steps`);
        add(chosen, "div").innerHTML = workoutGraph(workout, highestFtp(workout) ?? state.ftpW);
      } else add(training.content, "p", state.nextRide ? `No program chosen. Next in your training: ${state.nextRide}` : "No program chosen.");
      choose.textContent = workout ? "Choose another program" : "Choose a program";
      remove.hidden = !workout;
    },
    close: () => page.remove(),
  };
}
