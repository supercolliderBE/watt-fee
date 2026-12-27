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
  /** Where the route starts. Unknown if its location was not kept. */
  countryOf(route: Route): string | undefined;
  /** Starts the page again with this route. */
  ride(route: Route): void;
  /** Whether that would end a ride or a connection. */
  isBusy(): boolean;
}

const WITH_THE_GAME = "Comes with the game";
const UNKNOWN = "Country unknown";

/** Puts routes in groups. Countries and the routes in them go by name, and the other groups come last. */
export function groupRoutes(routes: Route[], groupOf: (route: Route) => string): [name: string, routes: Route[]][] {
  const groups = new Map<string, Route[]>();
  for (const route of routes.toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))) {
    const name = groupOf(route);
    groups.set(name, [...(groups.get(name) ?? []), route]);
  }
  const rank = (name: string) => [UNKNOWN, WITH_THE_GAME].indexOf(name);
  return [...groups].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "en"));
}

/**
 * Lets the rider choose a route, or make one of a ride they did. `own` are the routes that they made.
 * Returns a function that goes back to the list of all routes.
 */
export function showRouteMenu(panel: HTMLElement, builtIn: Route[], own: Route[], current: Route, actions: Actions): () => void {
  const body = document.createElement("div");
  panel.append(body);
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".gpx,application/gpx+xml" });

  const groupOf = (route: Route) => actions.countryOf(route) ?? (builtIn.includes(route) ? WITH_THE_GAME : UNKNOWN);

  const noteOn = (route: Route) => [builtIn.includes(route) ? "comes with the game" : "", route.id === current.id ? "You are here" : ""].filter(Boolean).join(" · ");

  /** Shows all routes by country. The country of `shown` is open. */
  const showList = (message = "", shown = current) => {
    body.replaceChildren();
    const text = add(body, "p", message, "message");
    const actionsPart = add(body, "div", "", "stack");
    const open = add(actionsPart, "button", "Add your own ride (GPX file)", "primary");
    open.addEventListener("click", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      text.textContent = "Reading the ride…";
      actions.read(file).then(showImport, (error: unknown) =>
        (text.textContent = error instanceof RouteProblem ? error.message : `This file could not be read: ${reasonOf(error)}`));
    };
    add(body, "p", "Your ride stays on this computer. It is not uploaded, and not shared with other riders or anyone else.", "privacy");
    const data = add(body, "details");
    add(data, "summary", "How is my data used?");
    const facts = add(data, "ul");
    for (const fact of [
      "The file is read here, in your browser, and not sent anywhere.",
      "Saved in this browser: the name, the shape of the road, its heights and where it is.",
      "Never saved: dates, times, heart rate, power, and which device you used.",
      "One thing goes out: to show the real land, the game asks for maps of the area: hills from Amazon, woods and water from Microsoft, and buildings and roads from OpenFreeMap. All three can then see your internet address and roughly where the route is, but not the ride itself.",
      "Deleting a route deletes it from this browser, together with all saved maps.",
      "If sharing with other riders is added later, nothing of yours is shared unless you choose to.",
    ]) add(facts, "li", fact);
    for (const [name, routes] of groupRoutes([...own, ...builtIn], groupOf)) {
      const group = add(body, "details", "", "country") as HTMLDetailsElement;
      add(group, "summary", `${name} (${routes.length})`);
      const list = add(group, "div", "", "stack");
      // Only when it opens: drawing the hills of very many routes takes time.
      group.addEventListener("toggle", () => {
        if (!group.open || list.childElementCount > 0) return;
        if (name === UNKNOWN) add(list, "p", "These have no saved location. Import the ride again to get its country and its real hills.");
        for (const route of routes) {
          const item = add(list, "button", "", "choice");
          item.setAttribute("aria-current", String(route.id === current.id));
          describe(item, route, noteOn(route));
          item.addEventListener("click", () => showRoute(route));
        }
      });
      group.open = routes.includes(shown);
    }
    const help = add(body, "details");
    add(help, "summary", "Where do I get a GPX file?");
    const places = add(help, "ul");
    add(places, "li", "Strava: open your ride on the website, click the three dots, then Export GPX.");
    add(places, "li", "Garmin Connect: open the activity on the website, click the gear, then Export to GPX.");
  };

  const showRoute = (route: Route) => {
    body.replaceChildren();
    const isCurrent = route.id === current.id;
    describe(add(body, "div", "", "choice"), route, noteOn(route));
    if (!isCurrent && actions.isBusy()) add(body, "p", "Changing the route ends this ride, and you will have to connect your devices again.");
    const buttons = add(body, "div", "", "stack");
    if (!isCurrent) add(buttons, "button", "Ride this route", "primary").addEventListener("click", () => actions.ride(route));
    if (own.includes(route)) add(buttons, "button", "Delete this route").addEventListener("click", () => showDelete(route));
    add(buttons, "button", "All routes").addEventListener("click", () => showList("", route));
  };

  const showDelete = (route: Route) => {
    body.replaceChildren();
    const isCurrent = route.id === current.id;
    add(body, "p", `Delete “${route.name}”? This cannot be undone, but you can import the ride again.`);
    if (isCurrent) add(body, "p", `You are on this route now. ${actions.isBusy() ? "Your ride ends, you will have to connect your devices again, and the" : "The"} game goes to ${builtIn[0]!.name}.`);
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, delete it").addEventListener("click", () => {
      actions.remove(route).then(() => {
        if (isCurrent) return actions.ride(builtIn[0]!);
        own.splice(own.indexOf(route), 1);
        showList();
      }, (error: unknown) => showList(`The route could not be deleted: ${reasonOf(error)}`));
    });
    add(buttons, "button", "No, keep it").addEventListener("click", () => showRoute(route));
  };

  const showImport = ({ route, hasHeights }: { route: Route; hasHeights: boolean }) => {
    body.replaceChildren();
    const card = add(body, "div", "", "choice");
    describe(card, route, actions.countryOf(route) ?? "");
    card.querySelector("b")!.remove();
    const label = add(body, "label", "Name of the route", "name");
    const name = add(label, "input") as HTMLInputElement;
    Object.assign(name, { value: route.name, maxLength: LONGEST_ROUTE_NAME });
    if (!hasHeights) add(body, "p", "This file has no heights, so the route will be flat.", "message");
    add(body, "p", route.location
      ? "The road, its heights and its real location are kept, in this browser only. Dates, times, heart rate, power and your device are left out. To build the real land, the game asks the public map services of Amazon (hills), Microsoft (woods and water) and OpenFreeMap (buildings, roads and rivers) for maps of the area, so they can see roughly where it is. What houses look like, and single trees, are made up."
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
    add(buttons, "button", "Save for later").addEventListener("click", () => save((saved) => showList("", saved)));
    add(buttons, "button", "Cancel").addEventListener("click", () => showList());
  };

  showList();
  return () => showList();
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
