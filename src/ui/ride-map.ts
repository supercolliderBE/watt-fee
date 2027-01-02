// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "../core/route/route.ts";
import { distanceMarks } from "./distance-marks.ts";
import { paintLand, type Frame, type MapLand } from "./map-land.ts";

const MOST_CORNERS = 1000; // more could not be seen
const SHAPE = 1.25; // the map is this much wider than high, as in ride.css
const ROOM = 1.32; // around the route, also for the flags and numbers
const SMALLEST_M = 300;
const CLOSE_M = 1200; // from left to right, seen from close by
const [CLOSE_STEP_M, CLOSE_STEPS] = [10, 120]; // the road is drawn so far before and behind the rider
const CLOSE_MARK_M = 500;
const LABEL_AWAY = 0.075; // from the middle of the road to that of a number, compared to the width of the map
const EDGE = 0.045; // numbers stay this far from the edge
const [LABEL_ROOM, FLAG_ROOM] = [0.1, 0.12]; // between numbers, and between a number and a flag
const FLAGS_ABOVE = 0.03; // more room above the route than below it, compared to the width
const AROUND = 2.5; // from close by, the land is painted for a piece so much larger than the map, which then moves over it
const NEW_LAND = 0.45; // and painted again when the rider is this far from its middle, compared to the width of the map
const MOVES_M = 2; // the rider has to move this far before the map does

interface Place { east: number; north: number }

/** The part of the land that shows all places, in the shape of the map: its left and upper edge, and its width, in metres. */
export function frameAround(places: readonly Place[]): { west: number; north: number; widthM: number } {
  const edges = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
  for (const { east, north } of places) {
    edges.west = Math.min(edges.west, east);
    edges.east = Math.max(edges.east, east);
    edges.south = Math.min(edges.south, north);
    edges.north = Math.max(edges.north, north);
  }
  const widthM = ROOM * Math.max(SMALLEST_M, edges.east - edges.west, (edges.north - edges.south) * SHAPE);
  return { west: (edges.west + edges.east - widthM) / 2, north: (edges.south + edges.north + widthM / SHAPE) / 2, widthM };
}

const awayM = (a: Place, b: Place) => Math.hypot(a.east - b.east, a.north - b.north);

/** Where the number of a place beside the road goes: on the side with the most room, and not over the edge of the map. */
export function labelBeside(place: Place & { heading: number }, road: readonly Place[], widthM: number, frame?: ReturnType<typeof frameAround>): Place {
  const edgeM = EDGE * widthM;
  const isOutside = ({ east, north }: Place) => frame !== undefined
    && (east < frame.west + edgeM || east > frame.west + widthM - edgeM || north > frame.north - edgeM || north < frame.north - widthM / SHAPE + edgeM);
  const roomAt = (label: Place) => isOutside(label) ? -1 : road.reduce((least, one) => Math.min(least, awayM(label, one)), Infinity);
  const [left, right] = [1, -1].map((side) => ({
    east: place.east - side * LABEL_AWAY * widthM * Math.sin(place.heading), north: place.north + side * LABEL_AWAY * widthM * Math.cos(place.heading),
  })) as [Place, Place];
  return roomAt(left) > roomAt(right) ? left : right;
}

const line = (places: readonly Place[]) => places.map(({ east, north }) => `${east.toFixed(1)},${(-north).toFixed(1)}`).join(" ");

interface Painted { canvas: HTMLCanvasElement | undefined; frame: Frame; middle: Place }
interface Mark { atM: number; place: Place; label: Place; text: string }

/** A flag on a pole that stands on the road. That of the finish is chequered. */
const flag = (kind: "map-start" | "map-end", name: string) => `<svg class="map-flag ${kind}" viewBox="0 0 20 24" role="img" aria-label="${name}">
  <path class="pole" d="M3 23V2" /><path class="cloth" d="M3 2.5Q7 .5 11 2.5T19 2.5V12.5Q15 14.5 11 12.5T3 12.5Z" />
  ${kind === "map-end" ? `<path class="checks" d="M3 2.5Q5 1.5 7 1.6V6.6Q5 6.5 3 7.5ZM11 2.5Q13 3.5 15 3.4V8.4Q13 8.5 11 7.5ZM7 6.6Q9 6.5 11 7.5V12.5Q9 11.5 7 11.6ZM15 8.4Q17 8.5 19 7.5V12.5Q17 13.5 15 13.4Z" />` : ""}
</svg>`;

/** Shows the road from above, with north up, and where the rider is. A click changes between the whole route and the road nearby. With `land`, the real land is below it. Returns a function that moves the rider. */
export function showRideMap(parent: HTMLElement, road: Road, land?: MapLand): (distanceM: number, isBack: boolean) => void {
  const corners = Math.min(MOST_CORNERS, road.samples.length);
  const along = Array.from({ length: corners + 1 }, (_, i) => road.at((i / corners) * road.lengthM));
  const around = frameAround(along);
  const whole = { ...around, north: around.north + FLAGS_ABOVE * around.widthM };
  const map = document.createElement("button");
  map.className = "card map";
  map.innerHTML = `
    <span class="map-land"></span>
    <svg class="map-road" aria-hidden="true"><polyline class="edge" /><polyline class="ahead" /><polyline class="ridden" /></svg>
    <span class="map-numbers"></span>
    ${road.isLoop ? "" : flag("map-start", "Start")}${flag("map-end", "Finish")}
    <span class="map-mark map-rider"><svg viewBox="-10 -10 20 20"><path d="M0 -8 6.5 7 0 3.6 -6.5 7Z" /></svg></span>`;
  parent.append(map);
  const [edge, ahead, ridden] = [...map.querySelectorAll("polyline")] as [SVGPolylineElement, SVGPolylineElement, SVGPolylineElement];
  const drawing = map.querySelector("svg")!;
  const me = map.querySelector<HTMLElement>(".map-rider")!;
  /** The road before and behind a place. */
  const nearby = (distanceM: number) => Array.from({ length: 2 * CLOSE_STEPS + 1 }, (_, i) => {
    const atM = distanceM + (i - CLOSE_STEPS) * CLOSE_STEP_M;
    return road.at(road.isLoop ? (atM + road.lengthM) % road.lengthM : Math.min(road.lengthM, Math.max(0, atM)));
  });
  const numbers = map.querySelector<HTMLElement>(".map-numbers")!;
  const [start, finish] = [map.querySelector<SVGElement>(".map-start"), map.querySelector<SVGElement>(".map-end")!];
  const [first, last] = [along[0]!, along.at(-1)!];
  /** The middle of the flags, above their foot. */
  const flags = (road.isLoop ? [last] : [first, last]).map(({ east, north }) => ({ east: east + 0.035 * whole.widthM, north: north + 0.055 * whole.widthM }));
  // Numbers of kilometres: round ones for the whole route, and every half kilometre from close by. A number without enough room is left out.
  const marks: { far: Mark[]; close: Mark[] } = { far: [], close: [] };
  for (const { at, text } of distanceMarks(road.lengthM).slice(1, -1)) {
    const place = road.at(at * road.lengthM);
    const label = labelBeside(place, along, whole.widthM, whole);
    const isFree = marks.far.every((other) => awayM(other.label, label) > LABEL_ROOM * whole.widthM) && flags.every((cloth) => awayM(cloth, label) > FLAG_ROOM * whole.widthM);
    if (isFree) marks.far.push({ atM: at * road.lengthM, place, label, text });
  }
  // Whole kilometres go first.
  for (const fromM of [2 * CLOSE_MARK_M, CLOSE_MARK_M]) {
    for (let atM = fromM; atM < road.lengthM - CLOSE_MARK_M / 4; atM += 2 * CLOSE_MARK_M) {
      const place = road.at(atM);
      const label = labelBeside(place, nearby(atM), CLOSE_M);
      if (marks.close.every((other) => awayM(other.label, label) > LABEL_ROOM * CLOSE_M)) marks.close.push({ atM, place, label, text: String(atM / 1000) });
    }
  }
  const ground = map.querySelector<HTMLElement>(".map-land")!;
  /** The pictures of the land that are ready, and the piece that is being painted. */
  const painted: { far?: Painted | undefined; close?: Painted | undefined } = {};
  let painting: { which: "far" | "close"; middle: Place } | undefined;
  const paint = async (which: "far" | "close", middle: Place, frame: Frame) => {
    const job = (painting = { which, middle });
    const canvas = land && await paintLand(land, frame, () => painting === job).catch((error: unknown) => void console.warn("The map has no land", error));
    if (painting !== job) return;
    painting = undefined;
    painted[which] = { canvas, frame, middle };
    map.classList.toggle("has-land", canvas !== undefined || map.classList.contains("has-land"));
    if (shown) draw(shown.distanceM, shown.isBack);
  };
  /** Puts the land below the road, and has it painted if it is not there yet. */
  const putLand = (here: Place, frame: { west: number; north: number; widthM: number }) => {
    if (!land) return;
    const which = isClose ? "close" : "far";
    const now = painted[which];
    const isFarFrom = (middle: Place) => isClose && awayM(middle, here) > NEW_LAND * CLOSE_M;
    if ((!now || isFarFrom(now.middle)) && !(painting?.which === which && !isFarFrom(painting.middle))) {
      const widthM = isClose ? AROUND * CLOSE_M : whole.widthM;
      const heightM = widthM / SHAPE;
      void paint(which, here, isClose ? { west: here.east - widthM / 2, north: here.north + heightM / 2, widthM, heightM } : { ...whole, heightM });
    }
    if (ground.firstChild !== (now?.canvas ?? null)) ground.replaceChildren(...(now?.canvas ? [now.canvas] : []));
    if (!now?.canvas) return;
    const { style } = now.canvas;
    style.width = `${(now.frame.widthM / frame.widthM) * 100}%`;
    style.left = `${((now.frame.west - frame.west) / frame.widthM) * 100}%`;
    style.top = `${((frame.north - now.frame.north) / (frame.widthM / SHAPE)) * 100}%`;
  };
  let isClose = false;
  let written = ""; // the numbers on the map now
  let shown: { distanceM: number; isBack: boolean } | undefined;

  /** Whether a place so far from the rider is on the road that is drawn from close by. */
  const isDrawn = (aheadM: number) => [0, ...(road.isLoop ? [road.lengthM, -road.lengthM] : [])].some((lapM) => Math.abs(aheadM + lapM) <= CLOSE_STEPS * CLOSE_STEP_M);

  const draw = (distanceM: number, isBack: boolean) => {
    const here = road.at(distanceM);
    const frame = isClose ? { west: here.east - CLOSE_M / 2, north: here.north + CLOSE_M / SHAPE / 2, widthM: CLOSE_M } : whole;
    const put = (part: HTMLElement | SVGElement, { east, north }: Place) => {
      part.style.left = `${((east - frame.west) / frame.widthM) * 100}%`;
      part.style.top = `${((frame.north - north) / (frame.widthM / SHAPE)) * 100}%`;
    };
    putLand(here, frame);
    drawing.setAttribute("viewBox", `${frame.west} ${-frame.north} ${frame.widthM} ${frame.widthM / SHAPE}`);
    let [before, after]: [Place[], Place[]] = [[], []];
    if (isClose) {
      const near = nearby(distanceM);
      [before, after] = [near.slice(0, CLOSE_STEPS), near.slice(CLOSE_STEPS + 1)];
    } else {
      const next = Math.floor((distanceM / road.lengthM) * corners) + 1;
      [before, after] = [along.slice(0, next), along.slice(next)];
    }
    const all = line([...before, here, ...after]);
    edge.setAttribute("points", all);
    ahead.setAttribute("points", all);
    ridden.setAttribute("points", line(isBack ? [here, ...after] : [...before, here]));
    put(me, here);
    if (start) put(start, first);
    put(finish, last);
    const seen = isClose ? marks.close.filter(({ atM }) => isDrawn(atM - distanceM)) : marks.far;
    if (seen.map(({ text }) => text).join() !== written) {
      written = seen.map(({ text }) => text).join();
      numbers.innerHTML = seen.map(({ text }) => `<i class="map-dot"></i><b class="map-number">${text}</b>`).join("");
    }
    seen.forEach(({ place, label }, i) => {
      put(numbers.children[2 * i] as HTMLElement, place);
      put(numbers.children[2 * i + 1] as HTMLElement, label);
    });
    me.style.rotate = `${90 - (here.heading * 180) / Math.PI + (isBack ? 180 : 0)}deg`;
  };
  const name = () => {
    map.title = isClose ? "Show the whole route" : "Show the road nearby";
    map.setAttribute("aria-label", `Map of the ride. ${map.title}`);
  };
  name();
  map.addEventListener("click", () => {
    isClose = !isClose;
    name();
    if (shown) draw(shown.distanceM, shown.isBack);
  });
  return (distanceM, isBack) => {
    if (shown && shown.isBack === isBack && Math.abs(shown.distanceM - distanceM) < MOVES_M) return;
    shown = { distanceM, isBack };
    draw(distanceM, isBack);
  };
}
