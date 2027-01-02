// SPDX-License-Identifier: AGPL-3.0-or-later
import { bestOf, bestTimes, POWER_TIMES_S, type RideFacts, weeksOf } from "../core/ride/history.ts";
import type { SavedRide } from "../core/ride/ride-recorder.ts";
import { addPart, clock } from "./ride-screen.ts";

const WEEKS = 8;
const TIMES: Record<(typeof POWER_TIMES_S)[number], string> = { 5: "5 seconds", 60: "1 minute", 300: "5 minutes", 1200: "20 minutes" };

const km = (metres: number) => `${(metres / 1000).toFixed(metres < 100_000 ? 1 : 0)} km`;
const day = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const dayOf = (ride: SavedRide) => new Date(ride.summary.startS * 1000).toLocaleDateString("en-GB", { dateStyle: "medium" });
const add = (parent: HTMLElement, tag: string, text: string, className = "") => {
  const part = addPart(parent, className, tag);
  part.textContent = text; // never as HTML: names come from files
  return part;
};

/** Such as "3 rides · 62.4 km · 840 m up · 2:31:10". */
export function thisWeek(rides: readonly SavedRide[]): string {
  const week = weeksOf(rides, new Date(), 1)[0]!;
  return week.rides === 0 ? "No rides yet this week" : `${week.rides} ${week.rides === 1 ? "ride" : "rides"} · ${km(week.distanceM)} · ${Math.round(week.climbM)} m up · ${clock(week.movingS)}`;
}

/** What was special about a ride, compared with all rides before it. */
export function recordsOf(one: RideFacts, all: readonly RideFacts[]): string[] {
  const earlier = all.filter(({ ride }) => ride.id !== one.ride.id && ride.summary.startS < one.ride.summary.startS);
  const records: string[] = [];
  if (one.routeS !== undefined) {
    const before = bestTimes(earlier).find(({ routeName }) => routeName === one.ride.routeName);
    const time = clock(one.routeS);
    records.push(!before ? `Your first time to the finish here: ${time}. That is the time to beat!`
      : one.routeS < before.timeS ? `Your best time on this route: ${time}. Before, it was ${clock(before.timeS)}.`
      : `To the finish in ${time}. Your best here is ${clock(before.timeS)}, on ${dayOf(before.ride)}.`);
  }
  const better = POWER_TIMES_S.flatMap((lengthS, i) => {
    const [now, before] = [one.bestW[i], bestOf(earlier, ({ bestW }) => bestW[i])];
    return now !== undefined && before && Math.round(now) > Math.round(before.value) ? [`${Math.round(now)} W for ${TIMES[lengthS]}`] : [];
  });
  if (better.length > 0) records.push(`Your highest power so far: ${better.join(", ")}.`);
  return records;
}

/** Shows the last weeks and the personal bests. A click on a best opens its ride. */
export function showHistory(parent: HTMLElement, facts: readonly RideFacts[], open: (ride: SavedRide) => void): void {
  const weeks = weeksOf(facts.map(({ ride }) => ride), new Date(), WEEKS);
  const most = Math.max(1, ...weeks.map(({ distanceM }) => distanceM));
  add(parent, "h3", "Your weeks");
  const list = addPart(parent, "weeks", "ol");
  weeks.forEach(({ monday, rides, distanceM, climbM, movingS }, i) => {
    const row = addPart(list, "", "li");
    add(row, "span", i === 0 ? "This week" : `From ${day(monday)}`);
    if (rides > 0) addPart(row, "bar").style.width = `${(distanceM / most) * 100}%`;
    add(row, "b", rides === 0 ? "–" : `${km(distanceM)} · ${Math.round(climbM)} m up · ${clock(movingS)}`);
  });

  add(parent, "h3", "Personal bests");
  const bests = addPart(parent, "stack");
  const best = (name: string, value: string, ride: SavedRide, more = "") => {
    const item = addPart(bests, "choice best", "button");
    add(item, "b", name);
    add(item, "strong", value);
    add(item, "span", [dayOf(ride), more].filter(Boolean).join(" · "));
    item.addEventListener("click", () => open(ride));
  };
  POWER_TIMES_S.forEach((lengthS, i) => {
    const found = bestOf(facts, ({ bestW }) => bestW[i]);
    if (found) best(`Power for ${TIMES[lengthS]}`, `${Math.round(found.value)} W`, found.ride, found.ride.routeName);
  });
  const longest = bestOf(facts, ({ ride }) => ride.summary.distanceM);
  if (longest) best("Longest ride", km(longest.value), longest.ride, longest.ride.routeName);
  const highest = bestOf(facts, ({ ride }) => ride.summary.climbM);
  if (highest && highest.value >= 1) best("Most climbing in one ride", `${Math.round(highest.value)} m`, highest.ride, highest.ride.routeName);

  const times = bestTimes(facts);
  add(parent, "h3", "Best times on routes");
  if (times.length === 0) add(parent, "p", "Ride a route to its finish, and your time is here.");
  else {
    const routes = addPart(parent, "stack");
    for (const { routeName, ride, timeS, times: count } of times) {
      const item = addPart(routes, "choice best", "button");
      add(item, "b", routeName);
      add(item, "strong", clock(timeS));
      add(item, "span", [dayOf(ride), count === 1 ? "ridden once" : `ridden ${count} times`].join(" · "));
      item.addEventListener("click", () => open(ride));
    }
  }
  add(parent, "p", "All rides that are kept here count, also those from before this page existed. Test rides do not, and neither does estimated power. Times are without your stops.", "privacy");
}
