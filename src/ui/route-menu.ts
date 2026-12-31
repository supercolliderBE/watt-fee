// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RouteCollection, RouteSummary } from "../core/route/collection.ts";
import { Elevation } from "../core/route/elevation.ts";
import { Road, type Route } from "../core/route/route.ts";
import { cleanRouteName, LONGEST_ROUTE_NAME, RouteProblem } from "../core/route/track.ts";
import { reasonOf } from "./connect-error.ts";
import { type Offline, showOffline } from "./offline.ts";
import { addBack, heightsAlong, profileLine } from "./ride-screen.ts";

interface Actions {
  /** Makes a route of a ride file. Saves nothing yet. */
  read(file: File): Promise<{ route: Route; hasHeights: boolean }>;
  save(route: Route): Promise<void>;
  remove(route: Route): Promise<void>;
  /** Where the route starts. Unknown if its location was not kept. */
  countryOf(route: Route): string | undefined;
  /** Whether there is a ride already. Before it, a route is only chosen. */
  isRiding(): boolean;
  /** Chooses this route. During a ride, it starts the page again. */
  ride(route: { id: string }): void;
  /** Whether that would end a ride or a connection. */
  isBusy(): boolean;
  offline: Offline;
}

const UNKNOWN = "Country unknown";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { numeric: true });

/** Puts routes in groups. Countries and the routes in them go by name, and routes without one come last. */
export function groupRoutes<T extends { name: string }>(routes: T[], groupOf: (route: T) => string): [name: string, routes: T[]][] {
  const groups = new Map<string, T[]>();
  for (const route of routes.toSorted(byName)) {
    const name = groupOf(route);
    groups.set(name, [...(groups.get(name) ?? []), route]);
  }
  return [...groups].sort(([a], [b]) => Number(a === UNKNOWN) - Number(b === UNKNOWN) || a.localeCompare(b, "en"));
}

/**
 * Lets the rider choose a route from a country or from a collection, or make one of a ride they did. `own` are the routes that they made. `standard` is used when theirs is gone.
 * Returns a function that goes back to the list of all routes.
 */
export function showRouteMenu(panel: HTMLElement, builtIn: RouteSummary[], standard: RouteSummary, own: Route[], collections: RouteCollection[], current: () => { id: string }, actions: Actions): () => void {
  const body = document.createElement("div");
  panel.append(body);
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".gpx,application/gpx+xml" });

  const noteOn = (route: Route) => [actions.countryOf(route) ?? UNKNOWN, hereNote(route)].filter(Boolean).join(" · ");
  const hereNote = ({ id }: { id: string }) => (id !== current().id ? "" : actions.isRiding() ? "You are here" : "Chosen");

  const showTabs = (chosen: "Countries" | "Collections" | "My routes") => {
    body.replaceChildren();
    const tabs = add(body, "div", "", "tabs");
    const all = [["Countries", () => showCountries()], ["Collections", () => showCollections()], ["My routes", () => showOwn()]] as const;
    for (const [name, show] of all.slice(0, own.length > 0 ? 3 : 2)) {
      const tab = add(tabs, "button", name);
      tab.setAttribute("aria-pressed", String(name === chosen));
      tab.addEventListener("click", show);
    }
  };

  /** A name that folds open to show its routes. These are drawn only then: drawing the hills of very many routes takes time. */
  const addGroup = <T extends { id: string }>(name: string, about: string, routes: T[], isOpen: boolean, describeIn: (item: HTMLElement, route: T) => void, choose: (route: T) => void, canSaveAll = false) => {
    const group = add(body, "details", "", "group") as HTMLDetailsElement;
    add(group, "summary", `${name} (${routes.length})`);
    const list = add(group, "div", "", "stack");
    group.addEventListener("toggle", () => {
      if (!group.open || list.childElementCount > 0) return;
      if (about) add(list, "p", about);
      if (canSaveAll) showOffline(list, routes.map(({ id }) => id), actions.offline);
      for (const route of routes) {
        const item = add(list, "button", "", "choice");
        item.setAttribute("aria-current", String(route.id === current().id));
        describeIn(item, route);
        item.addEventListener("click", () => choose(route));
      }
    });
    group.open = isOpen;
  };

  /** Shows the collections. All are closed, unless the rider comes back from `shown`. */
  const showCollections = (shown?: RouteSummary) => {
    showTabs("Collections");
    for (const { name, about, routes } of collections) {
      addGroup(name, about, routes, shown !== undefined && routes.includes(shown), (item, route) => describe(item, route, [route.country, hereNote(route)].filter(Boolean).join(" · ")), (route) => showSummary(route, "All collections", showCollections), true);
    }
  };

  const showSummary = (route: RouteSummary, back: string, goBack: (shown: RouteSummary) => void) => {
    body.replaceChildren();
    describe(add(body, "div", "", "choice"), route, hereNote(route));
    addRideButton(route);
    showOffline(body, [route.id], actions.offline);
    addBack(body, back, () => goBack(route));
  };

  /** Adds the place for the buttons of a route, with the first of them unless the rider is on it already. */
  const addRideButton = (route: { id: string }): HTMLElement => {
    const isCurrent = route.id === current().id;
    if (!isCurrent && actions.isBusy()) add(body, "p", "Changing the route ends this ride, and you will have to connect your sensors again.");
    const buttons = add(body, "div", "", "stack");
    if (!isCurrent) add(buttons, "button", actions.isRiding() ? "Ride this route" : "Choose this route", "primary").addEventListener("click", () => actions.ride(route));
    return buttons;
  };

  /** Shows the routes that come with the game. All countries are closed, unless the rider comes back from `shown`. */
  const showCountries = (shown?: RouteSummary) => {
    showTabs("Countries");
    addUpload();
    for (const [name, routes] of groupRoutes(builtIn, ({ country }) => country ?? UNKNOWN)) {
      addGroup(name, "", routes, shown !== undefined && routes.includes(shown), (item, route) => describe(item, route, hereNote(route)), (route) => showSummary(route, "All routes", showCountries));
    }
  };

  /** Shows what the rider made. */
  const showOwn = (message = "") => {
    if (own.length === 0) return showCountries();
    showTabs("My routes");
    addUpload(message);
    if (own.some((route) => !route.location)) add(body, "p", `“${UNKNOWN}” means that no location was saved. Import the ride again to get its country and its real hills.`);
    const list = add(body, "div", "", "stack");
    for (const route of own.toSorted(byName)) {
      const item = add(list, "button", "", "choice");
      item.setAttribute("aria-current", String(route.id === current().id));
      describeRoute(item, route, noteOn(route));
      item.addEventListener("click", () => showRoute(route));
    }
  };

  const addUpload = (message = "") => {
    const text = add(body, "p", message, "message");
    // Everything about adding a ride belongs together.
    const upload = add(body, "section", "", "upload");
    const open = add(upload, "button", "Add your own ride (GPX file)", "primary");
    open.addEventListener("click", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      text.textContent = "Reading the ride…";
      actions.read(file).then(showImport, (error: unknown) =>
        (text.textContent = error instanceof RouteProblem ? error.message : `This file could not be read: ${reasonOf(error)}`));
    };
    add(upload, "p", "Your ride stays on this computer. It is not uploaded, and not shared with other riders or anyone else.", "privacy");
    const data = add(upload, "details");
    add(data, "summary", "How is my data used?");
    const facts = add(data, "ul");
    for (const fact of [
      "The file is read here, in your browser, and not sent anywhere.",
      "Saved in this browser: the name, the shape of the road, its heights and where it is.",
      "Never saved: dates, times, heart rate, power, and which device you used.",
      "One thing goes out: to show the real land, the game asks for maps of the area: hills from Amazon, woods and water from Microsoft, and buildings and roads from OpenFreeMap. All three can then see your internet address and roughly where the route is, but not the ride itself.",
      "Deleting a route deletes it from this browser, together with its maps, and all other maps that you did not save for offline.",
      "If sharing with other riders is added later, nothing of yours is shared unless you choose to.",
    ]) add(facts, "li", fact);
    const help = add(upload, "details");
    add(help, "summary", "Where do I get a GPX file?");
    const places = add(help, "ul");
    add(places, "li", "Strava: open your ride on the website, click the three dots, then Export GPX.");
    add(places, "li", "Garmin Connect: open the activity on the website, click the gear, then Export to GPX.");
  };

  const showRoute = (route: Route) => {
    body.replaceChildren();
    describeRoute(add(body, "div", "", "choice"), route, noteOn(route));
    const buttons = addRideButton(route);
    add(buttons, "button", "Delete this route", "delete").addEventListener("click", () => showDelete(route));
    if (route.location) showOffline(body, [route.id], actions.offline);
    addBack(body, "All routes", () => showOwn());
  };

  const showDelete = (route: Route) => {
    body.replaceChildren();
    const isCurrent = route.id === current().id;
    add(body, "p", `Delete “${route.name}”? This cannot be undone, but you can import the ride again.`);
    if (isCurrent) add(body, "p", !actions.isRiding() ? `You chose this route for your ride. That becomes ${standard.name}.` : `You are on this route now. ${actions.isBusy() ? "Your ride ends, you will have to connect your sensors again, and the" : "The"} game goes to ${standard.name}.`);
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, delete it", "delete").addEventListener("click", () => {
      actions.remove(route).then(() => {
        own.splice(own.indexOf(route), 1);
        if (isCurrent) actions.ride(standard);
        showOwn();
      }, (error: unknown) => showOwn(`The route could not be deleted: ${reasonOf(error)}`));
    });
    add(buttons, "button", "No, keep it").addEventListener("click", () => showRoute(route));
  };

  const showImport = ({ route, hasHeights }: { route: Route; hasHeights: boolean }) => {
    body.replaceChildren();
    const card = add(body, "div", "", "choice");
    describeRoute(card, route, actions.countryOf(route) ?? "");
    card.querySelector("b")!.remove();
    const label = add(body, "label", "Name of the route", "name");
    const name = add(label, "input") as HTMLInputElement;
    Object.assign(name, { value: route.name, maxLength: LONGEST_ROUTE_NAME });
    if (!hasHeights) add(body, "p", "This file has no heights, so the route will be flat.", "message");
    add(body, "p", route.location
      ? "The road, its heights and its real location are kept, in this browser only. Dates, times, heart rate, power and your device are left out. To build the real land, the game asks the public map services of Amazon (hills), Microsoft (woods and water) and OpenFreeMap (buildings, roads and rivers) for maps of the area, so they can see roughly where it is. What houses look like, and single trees, are made up."
      : "Only the shape of the road is kept, in this browser. Dates, times, heart rate, power, your device and the real location are left out. The landscape is made up.");
    if (actions.isBusy()) add(body, "p", "Riding it now ends this ride, and you will have to connect your sensors again.");
    const problem = add(body, "p", "", "message");
    const buttons = add(body, "div", "", "stack");
    const save = (then: (saved: Route) => void) => {
      const saved = { ...route, name: cleanRouteName(name.value) };
      actions.save(saved).then(() => {
        own.push(saved);
        then(saved);
      }, (error: unknown) => (problem.textContent = `The route could not be saved: ${reasonOf(error)}`));
    };
    add(buttons, "button", actions.isRiding() ? "Save and ride" : "Save and choose", "primary").addEventListener("click", () => save(actions.ride));
    add(buttons, "button", "Save for later", "save").addEventListener("click", () => save(() => showOwn()));
    add(buttons, "button", "Cancel").addEventListener("click", () => showOwn());
  };

  showCountries();
  return () => showCountries();
}

/** What the menus show of a route that a rider made. */
export function summaryOfOwn({ id, name, segments }: Route): RouteSummary {
  const { points, isLoop } = segments[0]!;
  const road = new Road(points, isLoop);
  return { id, name, lengthM: road.lengthM, climbM: new Elevation(road).climbPerLapM, heights: heightsAlong(road) };
}

function describeRoute(parent: HTMLElement, route: Route, note: string): void {
  const kind = [route.segments[0]!.isLoop ? "loop" : "one way", route.location ? "real hills" : "", note].filter(Boolean).join(" · ");
  describe(parent, summaryOfOwn(route), kind);
}

/** Name, length, climbing and the shape of the hills. */
export function describe(parent: HTMLElement, { name, lengthM, climbM, heights }: RouteSummary, note: string): void {
  add(parent, "b", name);
  const facts = [`${(lengthM / 1000).toFixed(1)} km`, `${Math.round(climbM)} m climbing`, note];
  add(parent, "span", facts.filter(Boolean).join(" · "));
  const drawing = add(parent, "div");
  drawing.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="${profileLine(heights)}" /></svg>`;
}

function add(parent: HTMLElement, tag: string, text = "", className = ""): HTMLElement {
  const part = document.createElement(tag);
  part.textContent = text; // never as HTML: names come from files
  if (className) part.className = className;
  parent.append(part);
  return part;
}
