// SPDX-License-Identifier: AGPL-3.0-or-later
import { Elevation } from "../core/route/elevation.ts";
import { Road, type Route } from "../core/route/route.ts";
import { cleanRouteName, LONGEST_ROUTE_NAME, RouteProblem } from "../core/route/track.ts";
import { reasonOf } from "./connect-error.ts";
import { profileLine } from "./ride-screen.ts";

interface Actions {
  /** Makes a route of a ride file. Saves nothing yet. */
  read(file: File): Promise<{ route: Route; hasHeights: boolean }>;
  save(route: Route): Promise<void>;
  remove(route: Route): Promise<void>;
  /** Starts the page again with this route. */
  ride(route: Route): void;
  /** Whether that would end a ride or a connection. */
  isBusy(): boolean;
}

/** Lets the rider choose a route, or make one of a ride they did. `own` are the routes that they made. */
export function showRouteMenu(panel: HTMLElement, builtIn: Route[], own: Route[], current: Route, actions: Actions): void {
  const body = document.createElement("div");
  panel.append(body);
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".gpx,application/gpx+xml" });

  const showList = (message = "") => {
    body.replaceChildren();
    const text = add(body, "p", message, "message");
    const list = add(body, "div", "", "stack");
    for (const route of [...builtIn, ...own]) {
      const item = add(list, "button", "", "choice");
      item.setAttribute("aria-current", String(route.id === current.id));
      describe(item, route, route.id === current.id ? "You are here" : "");
      item.addEventListener("click", () => showRoute(route));
    }
    const actionsPart = add(body, "div", "", "stack");
    const open = add(actionsPart, "button", "Import a ride (GPX file)", "primary");
    open.addEventListener("click", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      text.textContent = "Reading the ride…";
      actions.read(file).then(showImport, (error: unknown) =>
        (text.textContent = error instanceof RouteProblem ? error.message : `This file could not be read: ${reasonOf(error)}`));
    };
    const help = add(body, "details");
    add(help, "summary", "Where do I get a GPX file?");
    const places = add(help, "ul");
    add(places, "li", "Strava: open your ride on the website, click the three dots, then Export GPX.");
    add(places, "li", "Garmin Connect: open the activity on the website, click the gear, then Export to GPX.");
  };

  const showRoute = (route: Route) => {
    body.replaceChildren();
    describe(add(body, "div", "", "choice"), route, "");
    if (route.id !== current.id && actions.isBusy()) add(body, "p", "Changing the route ends this ride, and you will have to connect your devices again.");
    const buttons = add(body, "div", "", "stack");
    if (route.id !== current.id) add(buttons, "button", "Ride this route", "primary").addEventListener("click", () => actions.ride(route));
    if (own.includes(route) && route.id !== current.id) {
      const remove = add(buttons, "button", "Remove this route");
      remove.addEventListener("click", () => {
        if (remove.textContent === "Remove this route") {
          remove.textContent = "Remove it for good?";
          return;
        }
        actions.remove(route).then(() => {
          own.splice(own.indexOf(route), 1);
          showList();
        }, (error: unknown) => showList(`The route could not be removed: ${reasonOf(error)}`));
      });
    }
    add(buttons, "button", "All routes").addEventListener("click", () => showList());
  };

  const showImport = ({ route, hasHeights }: { route: Route; hasHeights: boolean }) => {
    body.replaceChildren();
    const card = add(body, "div", "", "choice");
    describe(card, route, "");
    card.querySelector("b")!.remove();
    const label = add(body, "label", "Name of the route", "name");
    const name = add(label, "input") as HTMLInputElement;
    Object.assign(name, { value: route.name, maxLength: LONGEST_ROUTE_NAME });
    if (!hasHeights) add(body, "p", "This file has no heights, so the route will be flat.", "message");
    add(body, "p", route.location
      ? "The road, its heights and its real location are kept, in this browser only. Dates, times, heart rate, power and your device are left out. To build the real hills, the game asks Amazon's public map store for the land around this route, so Amazon can see roughly where it is. Trees and houses are made up."
      : "Only the shape of the road is kept, in this browser. Dates, times, heart rate, power, your device and the real location are left out. The landscape is made up.");
    if (actions.isBusy()) add(body, "p", "Riding it now ends this ride, and you will have to connect your devices again.");
    const problem = add(body, "p", "", "message");
    const buttons = add(body, "div", "", "stack");
    const save = (then: (saved: Route) => void) => {
      const saved = { ...route, name: cleanRouteName(name.value) };
      actions.save(saved).then(() => {
        own.push(saved);
        then(saved);
      }, (error: unknown) => (problem.textContent = `The route could not be saved: ${reasonOf(error)}`));
    };
    add(buttons, "button", "Save and ride", "primary").addEventListener("click", () => save(actions.ride));
    add(buttons, "button", "Save for later").addEventListener("click", () => save(() => showList()));
    add(buttons, "button", "Cancel").addEventListener("click", () => showList());
  };

  showList();
}

/** Name, length, climbing and the shape of the hills. */
function describe(parent: HTMLElement, route: Route, note: string): void {
  const segment = route.segments[0]!;
  const road = new Road(segment.points, segment.isLoop);
  add(parent, "b", route.name);
  const facts = [`${(road.lengthM / 1000).toFixed(1)} km`, `${Math.round(new Elevation(road).climbPerLapM)} m climbing`, segment.isLoop ? "loop" : "one way", route.location ? "real hills" : "", note];
  add(parent, "span", facts.filter(Boolean).join(" · "));
  const drawing = add(parent, "div");
  drawing.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="${profileLine(road)}" /></svg>`;
}

function add(parent: HTMLElement, tag: string, text = "", className = ""): HTMLElement {
  const part = document.createElement(tag);
  part.textContent = text; // never as HTML: names come from files
  if (className) part.className = className;
  parent.append(part);
  return part;
}
