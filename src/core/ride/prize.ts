// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RideSummary } from "./ride-recorder.ts";
import type { Surface } from "../route/surface.ts";

// A daft prize for everything that a rider finishes. The numbers are real, and what is made of them is nonsense.

/** From small to big. The bigger it is, the sillier the party. */
export type Occasion = "route" | "ride" | "test" | "week" | "collection";

/** What a trophy looks like. */
export type TrophyShape = "duck" | "slipper" | "clock" | "house" | "mountain" | "pot" | "ship" | "banana" | "bottle";
export interface Trophy {
  name: string;
  shape: TrophyShape;
}

export interface Prize {
  heading: string;
  /** What the rider may call themselves from now on. */
  title: string;
  facts: string[];
  /** The snack that puts its stamp on the card. */
  stamp: string;
}

/** Of one of each: roughly how much energy is in it, in kcal. Snacks that nobody can eat are left out. */
const FOOD: Record<string, [one: string, many: string, kcal: number]> = {
  wine: ["glass of wine", "glasses of wine", 125], croissant: ["croissant", "croissants", 270], cheese: ["slice of cheese", "slices of cheese", 110],
  pizza: ["pizza", "pizzas", 850], espresso: ["espresso", "espressos", 2], gelato: ["scoop of gelato", "scoops of gelato", 130],
  pretzel: ["pretzel", "pretzels", 280], beer: ["beer", "beers", 150], fries: ["portion of fries", "portions of fries", 400],
  waffle: ["waffle", "waffles", 290], chocolate: ["bar of chocolate", "bars of chocolate", 530], sushi: ["piece of sushi", "pieces of sushi", 45],
  onigiri: ["onigiri", "onigiri", 180], paella: ["plate of paella", "plates of paella", 600], sangria: ["glass of sangria", "glasses of sangria", 150],
  egg: ["egg", "eggs", 75], salmon: ["piece of salmon", "pieces of salmon", 300], cake: ["slice of cake", "slices of cake", 350],
  honey: ["spoon of honey", "spoons of honey", 60], sausage: ["sausage", "sausages", 300], burger: ["burger", "burgers", 500], donut: ["donut", "donuts", 260],
  pineapple: ["pineapple", "pineapples", 450], avocado: ["avocado", "avocados", 240], pie: ["pie", "pies", 450], lamington: ["lamington", "lamingtons", 220],
  boerewors: ["boerewors", "boerewors", 400], potjie: ["plate of potjie", "plates of potjie", 500], banana: ["banana", "bananas", 105],
};
const STAMPS: Record<string, string> = {
  wine: "🍷", croissant: "🥐", cheese: "🧀", pizza: "🍕", espresso: "☕", gelato: "🍨", pretzel: "🥨", beer: "🍺", cowbell: "🔔", duck: "🦆", banana: "🍌",
  fries: "🍟", waffle: "🧇", chocolate: "🍫", sushi: "🍣", onigiri: "🍙", paella: "🥘", sangria: "🍹", teapot: "🫖", egg: "🥚", salmon: "🐟", cake: "🍰", honey: "🍯",
  sausage: "🌭", burger: "🍔", donut: "🍩", pineapple: "🍍", bean: "🫘", avocado: "🥑", pie: "🥧", lamington: "🍰", boerewors: "🌭", potjie: "🍲", penguin: "🐧", polarbear: "🐻‍❄️",
};
/** What can be eaten in a country, as small pictures. There are always bananas. */
export function picturesOf(snacks: readonly string[]): string[] {
  const food = snacks.filter((snack) => snack in FOOD);
  return (food.length > 0 ? food : ["banana"]).map((snack) => STAMPS[snack]!);
}
/** One kilojoule on the pedals costs a body about one kilocalorie, because most of the energy becomes heat. */
const KCAL_PER_JOULE = 1 / 1000;

const GIRAFFE_M = 5;
const BANANA_M = 0.18;
const SNAIL_MPS = 0.001;
const TOASTER_W = 900;
const ANIMALS: [kmh: number, name: string][] = [[70, "an ostrich"], [48, "a cat"], [37, "a fast human"], [25, "a squirrel"], [14, "a chicken"], [6, "a duck in a hurry"]];

const pick = <T>(from: readonly T[], random: () => number): T => from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
/** Such as 0.4, 3.5, 41 or 5,300. */
const about = (value: number) => (value < 10 ? String(Math.round(value * 10) / 10) : Math.round(value).toLocaleString("en-GB"));

/** Real numbers of this ride, made into nonsense. What was not measured is left out. */
function factsOf({ workJ, climbM, distanceM, movingS, average, highest }: RideSummary, snacks: readonly string[], random: () => number): string[] {
  const facts: string[] = [];
  const kcal = (workJ ?? 0) * KCAL_PER_JOULE;
  if (kcal >= 5) {
    const [one, many, each] = FOOD[pick(snacks.filter((snack) => snack in FOOD), random) ?? "banana"]!;
    const count = about(kcal / each);
    facts.push(`You burned about ${count} ${count === "1" ? one : many}. ${pick(["They are not happy about it.", "They never saw it coming.", "You may now eat them back.", "Their families have been told."], random)}`);
  }
  if (climbM >= 2 * GIRAFFE_M) facts.push(`You climbed ${about(climbM / GIRAFFE_M)} giraffes, stacked. ${pick(["The giraffes agreed to this.", "The lowest one would like a word.", "Please do not try this at the zoo."], random)}`);
  if (distanceM >= 100) facts.push(`You rode ${about(distanceM / BANANA_M)} bananas far. ${pick(["Somebody had to put them down.", "Mind the peels.", "The last one was a bit brown."], random)}`);
  if (movingS >= 60) facts.push(`In the same time, a snail goes ${about(movingS * SNAIL_MPS)} metres. ${pick(["You won!", "The snail wants a rematch.", "But the snail did not sweat."], random)}`);
  if (average.powerW !== undefined && average.powerW >= 45) facts.push(`Your legs could run ${about(average.powerW / TOASTER_W)} toasters. ${pick(["Breakfast will take a while.", "The bread is getting warm.", "Do not quit your day job."], random)}`);
  const kmh = (highest.speedMps ?? 0) * 3.6;
  const animal = ANIMALS.find(([speed]) => kmh > speed);
  if (animal) facts.push(`For a moment you were faster than ${animal[1]}. ${pick(["It has been informed.", "It looked surprised.", "It was asleep, but still."], random)}`);
  return facts;
}

const ANY_TITLE = ["Chief of Sweat", "Keeper of the Squeaky Chain", "Minister of Wobbly Legs", "Professor of Going Round and Round", "Very Important Pedaller", "Friend of All Snacks", "Head of Heavy Breathing"];

function titlesFor({ climbM, distanceM, movingS }: RideSummary, surface: Surface): string[] {
  const titles: string[] = [];
  if (surface === "cobbles") titles.push("Cobble Whisperer", "Master of Shaken Bones");
  if (surface === "gravel") titles.push("Dust Magnet", "Ambassador of Small Stones");
  if (climbM >= 1000) titles.push("Goat, First Class", "Cloud Inspector");
  else if (climbM >= 300) titles.push("Certified Goat", "Ruler of the Rather Uphill");
  else if (climbM >= 30) titles.push("Ruler of the Slightly Uphill");
  else titles.push("Emperor Penguin of the Flat");
  if (distanceM < 3000) titles.push("Champion of the Very Short Distance");
  if (movingS >= 2 * 3600) titles.push("Saddle of Steel");
  return titles;
}

export interface Achievement {
  occasion: Occasion;
  /** Of the road, the ride, the week or the collection. */
  name: string;
  summary: RideSummary;
  /** What most of the road was made of, if that was special. */
  surface: Surface;
  /** The snacks of this country. */
  snacks: readonly string[];
  trophy?: Trophy | undefined;
  /** From the jury, for an FTP test. */
  score?: string | undefined;
}

const HEADINGS: Record<Occasion, (name: string) => string> = {
  route: (name) => `${name}: done!`,
  ride: (name) => `“${name}” is in the pocket!`,
  test: () => "The jury has spoken!",
  week: (name) => `A whole week done: ${name}!`,
  collection: (name) => `You finished ${name}. ALL of it!`,
};
const FACTS = 3;

/** `random` gives numbers from 0 to 1. */
export function prizeFor({ occasion, name, summary, surface, snacks, trophy, score }: Achievement, random: () => number): Prize {
  const special = [
    ...(trophy ? [`Your trophy: ${trophy.name}. It is not real gold. It is not even real.`] : []),
    ...(score ? [`${score} out of 10. ${pick(["Points lost for the face you made.", "The jury liked the breathing.", "One judge was asleep.", "The jury would like you to wipe the floor."], random)}`] : []),
  ];
  const facts = factsOf(summary, snacks, random).map((fact) => ({ fact, order: random() })).sort((a, b) => a.order - b.order).map(({ fact }) => fact);
  const titles = occasion === "route" ? titlesFor(summary, surface) : ANY_TITLE;
  return { heading: HEADINGS[occasion](name), title: pick(titles, random), facts: [...special, ...facts].slice(0, FACTS), stamp: STAMPS[pick(snacks, random)] ?? "🍌" };
}

/** From 9.1 to 9.9, because nobody who did an FTP test deserves less. */
export const juryScore = (random: () => number): string => (9 + Math.ceil(random() * 9 || 1) / 10).toFixed(1);
