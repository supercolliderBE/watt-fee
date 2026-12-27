// SPDX-License-Identifier: AGPL-3.0-or-later
import { durationOf, type Workout } from "../core/workout/workout.ts";

let graphs = 0; // each graph has its own stripes: those of a hidden one cannot be used
const USUAL_FTP_W = 200; // to draw steps in watts for a rider whose FTP is not known
const [GAP, MOST_WITH_GAPS] = [0.7, 60]; // between steps, in percent of the width
const HIGHEST = 1.5; // times FTP: a short sprint would make all other steps look flat

/** Draws the steps of a program: longer is wider, harder is higher and redder. Free parts are striped. */
export function workoutGraph(workout: Workout, ftpW = USUAL_FTP_W): string {
  const totalS = durationOf(workout);
  let startS = 0;
  const stripes = `free-part-${++graphs}`;
  const gap = workout.steps.length > MOST_WITH_GAPS ? 0 : GAP;
  const shapes = workout.steps.map(({ durationS, power }) => {
    const [from100, to100] = [startS, startS += durationS].map((s) => (s / totalS) * 100) as [number, number];
    const [left, right] = [from100.toFixed(3), (to100 - Math.min(gap, (to100 - from100) / 3)).toFixed(3)];
    const top = (part: number) => (100 - (Math.min(HIGHEST, Math.max(0.1, part)) / HIGHEST) * 100).toFixed(1);
    const unit = power?.isWatts ? ftpW : 1;
    const [from, to] = power ? [power.from / unit, power.to / unit] : [0.4, 0.4];
    return `<polygon points="${left},100 ${left},${top(from)} ${right},${top(to)} ${right},100" fill="${power ? colorOf(Math.max(from, to)) : `url(#${stripes})`}" />`;
  });
  return `<svg class="steps" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <pattern id="${stripes}" width="1.5" height="100" patternUnits="userSpaceOnUse"><rect width="0.75" height="100" fill="#b9c4d3" /></pattern>${shapes.join("")}</svg>`;
}

const colorOf = (part: number) => (part < 0.6 ? "#8fa3bf" : part < 0.76 ? "#5cc8ff" : part < 0.91 ? "#3ddc97" : part < 1.06 ? "#ffc53d" : part < 1.21 ? "#ff944d" : "#ff6b78");
