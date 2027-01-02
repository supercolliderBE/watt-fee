// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RideFacts } from "../core/ride/history.ts";
import type { SavedRide } from "../core/ride/ride-recorder.ts";
import { reasonOf } from "./connect-error.ts";
import { recordsOf, showHistory, thisWeek } from "./history.ts";
import { addBack, addPart, clock } from "./ride-screen.ts";
import { fileNameOf } from "./save-file.ts";

interface Actions {
  /** All rides, with the one of this moment. */
  list(): Promise<SavedRide[]>;
  /** The ride that is going on. Deleting it ends it, and starts the game again. */
  currentId: string;
  /** Whether they are also in the folder that the app and browsers share. */
  isShared: boolean;
  /** What can be compared between rides. It reads the whole ride, so it takes a moment. */
  factsOf(ride: SavedRide): RideFacts;
  save(ride: SavedRide): void;
  remove(ride: SavedRide): Promise<void>;
}

/** Shows the rides that were kept, and saves them as files. Returns a function that opens the list, or one ride. */
export function showRideList(parent: HTMLElement, actions: Actions): (id?: string) => Promise<void> {
  const body = addPart(parent, "rides");
  const add = (parentOf: HTMLElement, tag: string, text = "", className = "") => {
    const part = addPart(parentOf, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  const when = ({ summary }: SavedRide) => new Date(summary.startS * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const kilometres = ({ summary }: SavedRide) => `${(summary.distanceM / 1000).toFixed(1)} km`;

  const showList = (rides: SavedRide[], message = "") => {
    body.replaceChildren();
    if (message) add(body, "p", message, "message").setAttribute("role", "alert");
    if (rides.length === 0) add(body, "p", "No rides yet. Every ride is kept here by itself, also if you stop halfway.");
    const real = rides.filter(({ isPretend }) => !isPretend);
    if (real.length > 0) {
      const history = add(body, "button", "", "choice wide");
      add(history, "b", "Weeks and personal bests");
      add(history, "span", `This week: ${thisWeek(real)}`);
      history.addEventListener("click", () => {
        body.replaceChildren();
        showHistory(body, real.map(actions.factsOf), (ride) => showRide(ride, rides));
        addBack(body, "All rides", () => void open());
        body.parentElement?.scrollTo(0, 0);
      });
    }
    const list = add(body, "div", "", "stack");
    for (const ride of rides.toSorted((a, b) => b.summary.startS - a.summary.startS)) {
      const item = add(list, "button", "", "choice");
      add(item, "b", ride.routeName);
      add(item, "span", [when(ride), kilometres(ride), clock(ride.summary.movingS), ride.isPretend ? "test ride" : ""].filter(Boolean).join(" · "));
      item.addEventListener("click", () => showRide(ride, rides));
    }
    add(body, "p", actions.isShared ? "Your rides are also in your shared folder, as FIT files." : "Your rides are kept in this browser only. Save a ride as a file if you want to be sure to keep it.", "privacy");
  };

  const showRide = (ride: SavedRide, rides: SavedRide[]) => {
    const { average, highest, ...summary } = ride.summary;
    body.replaceChildren();
    const title = add(body, "div", "", "choice");
    add(title, "b", ride.routeName);
    add(title, "span", [when(ride), ride.workoutName].filter(Boolean).join(" · "));
    if (ride.isPretend) add(body, "p", "A test ride, with power that nobody pedalled. Better not to upload this one.");
    else {
      const all = rides.filter(({ isPretend }) => !isPretend).map(actions.factsOf);
      for (const record of recordsOf(all.find((one) => one.ride.id === ride.id)!, all)) add(body, "p", record, "record");
    }
    const facts = add(body, "dl", "", "facts-of-ride");
    const both = (name: string, kind: keyof typeof average, unit: string) => [["Average", average], ["Highest", highest]].map(([which, values]) => {
      const value = (values as typeof average)[kind];
      return [`${which} ${name}`, value === undefined ? undefined : `${Math.round(value)} ${unit}`];
    });
    for (const [name, value] of [
      ["Distance", kilometres(ride)], ["Time", clock(summary.movingS)],
      ["Climbing", `${Math.round(summary.climbM)} m`], ["Average speed", `${((average.speedMps ?? 0) * 3.6).toFixed(1)} km/h`],
      ...both("power", "powerW", "W"), ...both("heart rate", "heartRateBpm", "bpm"), ...both("cadence", "cadenceRpm", "rpm"),
    ]) {
      if (!value) continue;
      const fact = add(facts, "div");
      add(fact, "dt", name);
      add(fact, "dd", value);
    }
    const message = add(body, "p", "", "message");
    message.setAttribute("role", "status");
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Save for Garmin or Strava", "primary").addEventListener("click", () => {
      actions.save(ride);
      message.textContent = "Saved. The FIT file is in your downloads folder.";
    });
    add(buttons, "button", "Delete this ride", "delete").addEventListener("click", () => showDelete(ride, rides));
    addBack(body, "All rides", () => void open());
    const help = add(body, "details");
    add(help, "summary", "How do I add it to Garmin or Strava?");
    const steps = add(help, "ul");
    for (const step of [
      "Garmin: open connect.garmin.com on a computer, click the cloud with an arrow, choose Import Data, and choose the file.",
      "Strava: open strava.com/upload/select on a computer, and choose the file.",
      "The file has your speed, distance, climbing and place on the route each second, and your power, cadence and heart rate if they were measured. Estimated power is left out.",
      "The game does not send it anywhere.",
    ]) add(steps, "li", step);
  };

  const showDelete = (ride: SavedRide, rides: SavedRide[]) => {
    body.replaceChildren();
    add(body, "p", `Delete your ride on ${ride.routeName} of ${when(ride)}? This cannot be undone.`);
    if (ride.id === actions.currentId) add(body, "p", "This is the ride that you are doing now. It ends, you go back to the start, and you will have to connect your sensors again.");
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, delete it", "delete").addEventListener("click", () => {
      actions.remove(ride).then(() => showList(rides.filter((other) => other !== ride)), (error: unknown) => showList(rides, `The ride could not be deleted: ${reasonOf(error)}`));
    });
    add(buttons, "button", "No, keep it").addEventListener("click", () => showRide(ride, rides));
  };

  const open = async (id?: string) => {
    try {
      const rides = await actions.list();
      const ride = rides.find((one) => one.id === id);
      if (ride) showRide(ride, rides);
      else showList(rides);
    } catch (error) {
      showList([], `Your rides could not be read: ${reasonOf(error)}`);
    }
  };
  return open;
}

/** Such as "watt-fee-2026-12-27-1030-Mont-Ventoux.fit", in the rider's own time. */
export function rideFileName({ summary, routeName }: SavedRide): string {
  const local = new Date(summary.startS * 1000 - new Date(summary.startS * 1000).getTimezoneOffset() * 60_000).toISOString();
  return `watt-fee-${local.slice(0, 10)}-${local.slice(11, 16).replace(":", "")}-${fileNameOf(routeName).replace(/-$/, "")}.fit`;
}
