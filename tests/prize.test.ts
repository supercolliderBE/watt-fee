// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { juryScore, prizeFor, type Achievement } from "../src/core/ride/prize.ts";
import type { RideSummary } from "../src/core/ride/ride-recorder.ts";
import { shareOf } from "../src/core/route/surface.ts";
import { completes, ridesOf } from "../src/core/workout/collection.ts";
import { TRAINING } from "../src/core/workout/collections/all.ts";
import { RAISE_THE_ROOF } from "../src/core/workout/collections/raise-the-roof.ts";
import { randomNumbers } from "../src/world/random.ts";

const summary: RideSummary = { startS: 0, endS: 3600, movingS: 3600, distanceM: 30_000, climbM: 205, descentM: 10, workJ: 720_000, average: { powerW: 200, speedMps: 8.3 }, highest: { speedMps: 14 } };
const ride: Achievement = { occasion: "route", name: "Koppenberg", summary, surface: "cobbles", snacks: ["waffle"] };
/** Everything that can be on a card, from many tries. */
const all = (achievement: Achievement) => Array.from({ length: 300 }, (_, seed) => prizeFor(achievement, randomNumbers(seed)));

test("a prize has three facts, with the real numbers", () => {
  const prizes = all(ride);
  for (const { facts, heading } of prizes) expect([facts.length, heading]).toEqual([3, "Koppenberg: done!"]);
  const facts = prizes.flatMap(({ facts }) => facts).join("\n");
  for (const text of ["about 2.5 waffles", "climbed 41 giraffes", "166,667 bananas", "a snail goes 3.6 metres", "0.2 toasters", "faster than a cat"]) expect(facts).toContain(text);
  expect(prizes.map(({ title }) => title)).toContain("Cobble Whisperer");
});

test("nothing is made up about what was not measured", () => {
  const { workJ: _, ...unknown } = summary;
  const prizes = all({ ...ride, summary: { ...unknown, climbM: 0, average: {}, highest: {} } });
  const facts = prizes.flatMap(({ facts }) => facts).join("\n");
  expect(facts).not.toMatch(/burned|giraffe|toaster|faster|NaN|undefined/);
  expect(facts).toContain("bananas");
});

test("in a country without anything to eat there are always bananas", () => {
  expect(all({ ...ride, snacks: ["duck"] }).flatMap(({ facts }) => facts).join()).toContain("6.9 bananas");
});

test("a trophy and the jury come first", () => {
  const [prize] = all({ ...ride, occasion: "collection", name: "Raise the Roof", trophy: RAISE_THE_ROOF.trophy, score: "9.7" });
  expect(prize!.facts[0]).toContain("Loose Roof");
  expect(prize!.facts[1]).toContain("9.7 out of 10");
  for (const seed of [1, 2, 3, 4]) expect(Number(juryScore(randomNumbers(seed)))).toBeGreaterThan(9);
  expect([juryScore(() => 0), juryScore(() => 0.999)]).toEqual(["9.1", "9.9"]);
});

test("every collection has a trophy of its own", () => expect(new Set(TRAINING.map(({ trophy }) => trophy.shape)).size).toBe(TRAINING.length));

test("knows when a week or a whole collection is complete, but only the first time", () => {
  const rides = ridesOf(RAISE_THE_ROOF);
  const after = (count: number) => new Set(rides.slice(0, count).map(({ id }) => id));
  const at = (index: number) => ({ collection: RAISE_THE_ROOF, ride: rides[index]! });
  expect(completes(at(0), after(0))).toEqual({ occasion: "ride", name: "FTP test" });
  expect(completes(at(3), after(3))).toEqual({ occasion: "week", name: "Lay the bricks" });
  expect(completes(at(3), after(4)).occasion).toBe("ride");
  expect(completes(at(23), after(23))).toEqual({ occasion: "collection", name: "Raise the Roof" });
  expect(completes(at(23), after(24)).occasion).toBe("ride");
});

test("knows how much of a road is cobbles", () => {
  expect(shareOf([[100, "cobbles"], [300, "tarmac"], [800, "cobbles"]], "cobbles", 1000)).toBeCloseTo(0.4);
  expect(shareOf([], "cobbles", 1000)).toBe(0);
});
