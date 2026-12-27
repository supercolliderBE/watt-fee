// SPDX-License-Identifier: AGPL-3.0-or-later

/** One whistle, which can go up or down. */
export interface Note { atS: number; lengthS: number; fromHz: number; toHz: number }

type Bird = (random: () => number) => Note[];

/** Two notes, again and again, like a great tit. */
const tit: Bird = (random) => {
  const [high, low] = [3900 + random() * 700, 3000 + random() * 400];
  return Array.from({ length: 3 + Math.floor(random() * 3) }, (_, i) => [
    { atS: i * 0.34, lengthS: 0.1, fromHz: high, toHz: high * 0.98 },
    { atS: i * 0.34 + 0.15, lengthS: 0.13, fromHz: low, toHz: low * 0.98 },
  ]).flat();
};

/** Faster and lower, with a curl at the end, like a chaffinch. */
const finch: Bird = (random) => {
  const count = 8 + Math.floor(random() * 4);
  const notes: Note[] = [];
  let atS = 0;
  for (let i = 0; i < count; i++) {
    const hz = 5000 - (2000 * i) / count + random() * 150;
    notes.push({ atS, lengthS: 0.06, fromHz: hz, toHz: hz * 0.75 });
    atS += 0.16 - (0.08 * i) / count;
  }
  return [...notes, { atS, lengthS: 0.09, fromHz: 2500, toHz: 4300 }, { atS: atS + 0.11, lengthS: 0.12, fromHz: 4300, toHz: 2700 }];
};

/** Slow and never the same, like a blackbird. */
const blackbird: Bird = (random) => {
  let atS = 0;
  return Array.from({ length: 4 + Math.floor(random() * 4) }, () => {
    const lengthS = 0.12 + random() * 0.2;
    const fromHz = 1700 + random() * 1100;
    const note = { atS, lengthS, fromHz, toHz: fromHz * (0.8 + random() * 0.45) };
    atS += lengthS + 0.03 + random() * 0.09;
    return note;
  });
};

/** Short chirps, like a sparrow. */
const sparrow: Bird = (random) => Array.from({ length: 2 + Math.floor(random() * 4) }, (_, i) => {
  const fromHz = 3200 + random() * 600;
  return { atS: i * 0.28 + random() * 0.07, lengthS: 0.07, fromHz, toHz: fromHz * 1.35 };
});

const cuckoo: Bird = (random) => Array.from({ length: 2 + Math.floor(random() * 3) }, (_, i) => [
  { atS: i * 1.25, lengthS: 0.2, fromHz: 670, toHz: 660 },
  { atS: i * 1.25 + 0.42, lengthS: 0.32, fromHz: 535, toHz: 525 },
]).flat();

const BIRDS = [tit, finch, blackbird, sparrow];
const CUCKOO = 0.05; // once in a while is funny

/** The song of some bird. */
export function birdSong(random: () => number): Note[] {
  return (random() < CUCKOO ? cuckoo : BIRDS[Math.floor(random() * BIRDS.length)]!)(random);
}
