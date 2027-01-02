// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "../core/route/route.ts";

const MOST_CORNERS = 1000; // more could not be seen
const SHAPE = 1.25; // the map is this much wider than high, as in ride.css
const ROOM = 1.16; // around the route
const SMALLEST_M = 300;
const CLOSE_M = 1200; // from left to right, seen from close by
const [CLOSE_STEP_M, CLOSE_STEPS] = [10, 120]; // the road is drawn so far before and behind the rider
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

const line = (places: readonly Place[]) => places.map(({ east, north }) => `${east.toFixed(1)},${(-north).toFixed(1)}`).join(" ");

/** Shows the road from above, with north up, and where the rider is. A click changes between the whole route and the road nearby. Returns a function that moves the rider. */
export function showRideMap(parent: HTMLElement, road: Road): (distanceM: number, isBack: boolean) => void {
  const corners = Math.min(MOST_CORNERS, road.samples.length);
  const along = Array.from({ length: corners + 1 }, (_, i) => road.at((i / corners) * road.lengthM));
  const whole = frameAround(along);
  const map = document.createElement("button");
  map.className = "card map";
  map.innerHTML = `
    <svg aria-hidden="true"><polyline class="edge" /><polyline class="ahead" /><polyline class="ridden" /></svg>
    ${road.isLoop ? "" : `<span class="map-mark map-end"></span>`}<span class="map-mark map-start"></span>
    <span class="map-mark map-rider"><svg viewBox="-10 -10 20 20"><path d="M0 -8 6.5 7 0 3.6 -6.5 7Z" /></svg></span>`;
  parent.append(map);
  const [edge, ahead, ridden] = [...map.querySelectorAll("polyline")] as [SVGPolylineElement, SVGPolylineElement, SVGPolylineElement];
  const drawing = map.querySelector("svg")!;
  const me = map.querySelector<HTMLElement>(".map-rider")!;
  const [start, finish] = [map.querySelector<HTMLElement>(".map-start")!, map.querySelector<HTMLElement>(".map-end")];
  let isClose = false;
  let shown: { distanceM: number; isBack: boolean } | undefined;

  const draw = (distanceM: number, isBack: boolean) => {
    const here = road.at(distanceM);
    const frame = isClose ? { west: here.east - CLOSE_M / 2, north: here.north + CLOSE_M / SHAPE / 2, widthM: CLOSE_M } : whole;
    const put = (part: HTMLElement, { east, north }: Place) => {
      part.style.left = `${((east - frame.west) / frame.widthM) * 100}%`;
      part.style.top = `${((frame.north - north) / (frame.widthM / SHAPE)) * 100}%`;
    };
    drawing.setAttribute("viewBox", `${frame.west} ${-frame.north} ${frame.widthM} ${frame.widthM / SHAPE}`);
    let [before, after]: [Place[], Place[]] = [[], []];
    if (isClose) {
      const near = (step: number) => {
        const atM = distanceM + step * CLOSE_STEP_M;
        return road.isLoop ? road.at((atM + road.lengthM) % road.lengthM) : road.at(Math.min(road.lengthM, Math.max(0, atM)));
      };
      for (let step = 1; step <= CLOSE_STEPS; step++) {
        before.unshift(near(-step));
        after.push(near(step));
      }
    } else {
      const next = Math.floor((distanceM / road.lengthM) * corners) + 1;
      [before, after] = [along.slice(0, next), along.slice(next)];
    }
    const all = line([...before, here, ...after]);
    edge.setAttribute("points", all);
    ahead.setAttribute("points", all);
    ridden.setAttribute("points", line(isBack ? [here, ...after] : [...before, here]));
    put(me, here);
    put(start, along[0]!);
    if (finish) put(finish, along.at(-1)!);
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
