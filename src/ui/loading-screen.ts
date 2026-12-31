// SPDX-License-Identifier: AGPL-3.0-or-later
import { Elevation } from "../core/route/elevation.ts";
import type { Road } from "../core/route/route.ts";
import { addPart, heightsAlong, profileLine } from "./ride-screen.ts";

export interface LoadingScreen {
  /** What is being done, and how much of everything is ready, from 0 to 1. */
  show(what: string, part: number): void;
  /** Fades away, and shows what is below it. */
  close(): void;
}

const LINES = [
  "Pumping up the tyres", "Asking the cows to step aside", "Filling your bottles", "Smoothing the road. Not the hills, sorry",
  "Hiding giant snacks beside the road", "Having a word with the headwind", "Looking for the other sock", "Oiling the chain", "Combing the grass",
];
const LINE_MS = 3200;
const FADE_MS = 700; // as in ride.css
const [FIRST, LAST] = [0.05, 0.95]; // where the rider starts and ends, as parts of the width
const STEEPEST = 32; // degrees. The hills are drawn much steeper than they are

/** The hills of the route, with a rider who crosses them while everything loads. */
export function showLoading(root: HTMLElement, road: Road, route: { name: string; country: string | undefined; flag: string | undefined }): LoadingScreen {
  const page = addPart(root, "loading");
  const about = addPart(page, "about");
  addPart(about, "where").textContent = [route.flag, route.country].filter(Boolean).join(" ");
  addPart(about, "name", "h1").textContent = route.name; // never as HTML: names come from files
  addPart(about, "facts").textContent = `${(road.lengthM / 1000).toFixed(1)} km · ${Math.round(new Elevation(road).climbPerLapM)} m climbing`;

  const heights = smooth(heightsAlong(road), 0.012);
  const hill = profileLine(heights);
  const land = addPart(page, "land");
  land.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <linearGradient id="hill-shade" x2="0" y2="1"><stop offset="0" stop-color="#2f5a63" /><stop offset="1" stop-color="#14263a" /></linearGradient>
      <linearGradient id="done-shade" x2="0" y2="1"><stop offset="0" stop-color="#3ddc97" /><stop offset="1" stop-color="#14263a" /></linearGradient>
      <clipPath id="done-part"><rect width="0" height="100" /></clipPath>
      <polygon points="${ridge(8, 26, 2)}" class="far" />
      <polygon points="${ridge(38, 20, 5)}" class="middle" />
      <polygon points="${hill}" fill="url(#hill-shade)" />
      <polygon points="${hill}" fill="url(#done-shade)" clip-path="url(#done-part)" />
    </svg>
    <div class="cyclist" aria-hidden="true">${CYCLIST}</div>`;
  const done = land.querySelector("rect")!;
  const cyclist = land.querySelector<HTMLElement>(".cyclist")!;
  const legs = [...land.querySelectorAll(".leg")];
  // The corners of the drawing, without the two at its foot
  const line = hill.split(" ").slice(1, -1).map((corner) => Number(corner.split(",")[1]) / 100);

  const below = addPart(page, "below");
  const fun = addPart(below, "fun");
  fun.setAttribute("aria-hidden", "true");
  const status = addPart(below, "doing");
  const text = addPart(status, "what", "span");
  const percent = addPart(status, "percent", "span");

  let [goal, part, turn] = [0, 0, 0];
  let previous = performance.now();
  const first = Math.floor(Math.random() * LINES.length);
  const startedAt = previous;
  const move = (now: number) => {
    if (!page.isConnected) return;
    const elapsedS = Math.min(0.1, Math.max(0, (now - previous) / 1000));
    previous = now;
    const step = (goal - part) * (1 - Math.exp(-3 * elapsedS));
    part += step;
    turn += 60 * step + 1.5 * elapsedS;
    const across = FIRST + (LAST - FIRST) * part;
    const heightAt = (x: number) => {
      const place = Math.min(1, Math.max(0, x)) * (line.length - 1);
      const i = Math.min(line.length - 2, Math.floor(place));
      return line[i]! + (line[i + 1]! - line[i]!) * (place - i);
    };
    // As steep as the hill between the two wheels.
    const wheel = cyclist.offsetWidth / 3 / land.clientWidth;
    const rise = (heightAt(across + wheel) - heightAt(across - wheel)) * land.clientHeight;
    const slope = (Math.atan2(rise, 2 * wheel * land.clientWidth) * 180) / Math.PI;
    cyclist.style.left = `${across * 100}%`;
    cyclist.style.top = `${((heightAt(across + wheel) + heightAt(across - wheel)) / 2) * 100}%`;
    cyclist.style.rotate = `${Math.max(-STEEPEST, Math.min(STEEPEST, slope))}deg`;
    done.setAttribute("width", String(across * 100));
    legs.forEach((leg, i) => leg.setAttribute("points", legAt(turn + i * Math.PI)));
    const says = LINES[(first + Math.floor((now - startedAt) / LINE_MS)) % LINES.length]!;
    if (fun.textContent !== says) {
      fun.textContent = says;
      fun.style.animation = "none";
      void fun.offsetWidth; // so that it fades in again
      fun.style.animation = "";
    }
    requestAnimationFrame(move);
  };
  requestAnimationFrame(move);

  return {
    show: (what, now) => {
      goal = Math.max(goal, now);
      if (text.textContent !== what) text.textContent = what;
      percent.textContent = `${Math.round(goal * 100)} %`;
    },
    close: () => {
      goal = 1;
      page.classList.add("gone");
      setTimeout(() => page.remove(), FADE_MS);
    },
  };
}

/** Lets the browser draw, before work that keeps it busy. A page that nobody looks at is never drawn, so it does not wait for that. */
export const letDraw = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve));
  setTimeout(resolve, 200);
});

/** Without small bumps. `part` is how much of the road counts on each side. */
function smooth(heights: number[], part: number): number[] {
  const beside = Math.round(heights.length * part);
  return heights.map((_, i) => {
    const near = heights.slice(Math.max(0, i - beside), i + beside + 1);
    return near.reduce((a, b) => a + b) / near.length;
  });
}

/** Mountains far away, which are the same for every route. */
const ridge = (top: number, high: number, start: number) => `0,100 ${Array.from({ length: 101 }, (_, x) => {
  const wave = 0.5 * Math.sin(x * 0.11 + start) + 0.3 * Math.sin(x * 0.27 + 2 * start) + 0.12 * Math.sin(x * 0.71 + start);
  return `${x},${(top + high * (0.5 + 0.5 * wave)).toFixed(2)}`;
}).join(" ")} 100,100`;

const [HIP, PEDALS, CRANK, THIGH, SHIN] = [[39, 27], [47, 56], 7, 19, 19] as const;
/** Hip, knee and foot, when the pedals have turned so far. */
export function legAt(turn: number): string {
  const [x, y] = [PEDALS[0] + CRANK * Math.cos(turn), PEDALS[1] + CRANK * Math.sin(turn)];
  const [dx, dy] = [x - HIP[0], y - HIP[1]];
  const far = Math.hypot(dx, dy);
  const along = (THIGH ** 2 - SHIN ** 2 + far ** 2) / (2 * far);
  const out = Math.sqrt(Math.max(0, THIGH ** 2 - along ** 2)); // the knee points forward
  const knee = [HIP[0] + (dx * along + dy * out) / far, HIP[1] + (dy * along - dx * out) / far];
  return [HIP, knee, [x, y]].map(([a, b]) => `${a!.toFixed(1)},${b!.toFixed(1)}`).join(" ");
}

const spokes = [0, 45, 90, 135].map((degrees) => `<path d="M3 16H29" transform="rotate(${degrees} 16 16)" />`).join("");
/** Wheels are pictures of their own, because those keep turning while the browser is busy. */
const wheel = (side: string) => `<svg class="wheel ${side}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.2" />${spokes}</svg>`;
const CYCLIST = `${wheel("rear")}${wheel("front")}
  <svg class="body" viewBox="0 0 100 72">
    <polyline class="leg behind" />
    <path class="frame" d="M18 56L36 34L47 56ZM36 34L70 31L47 56M69 26L82 56" />
    <path class="black" d="M36 34L35 29M30 29H41M69 26L76 25Q81 27 77 32" />
    <polyline class="leg" />
    <path class="shirt" d="M39 26Q45 13 60 11" />
    <path class="skin" d="M61 13L65 23L75 25M63 10L66 7" />
    <circle class="face" cx="68" cy="5.5" r="4" />
    <path class="helmet" d="M61.5 4.5Q63 -1.5 69 -1Q74 0 74.5 4.5Z" />
  </svg>`;
