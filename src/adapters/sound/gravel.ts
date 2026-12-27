// SPDX-License-Identifier: AGPL-3.0-or-later

const STONES_PER_S = 40; // more than about 100 melt together into a hiss
const LONGEST_KNOCK_S = 0.05;

/** Tyres on gravel, that can be repeated without a gap: separate stones that knock against each other, over a soft low rumble. */
export function gravelSound(sampleRate: number, lengthS: number, random: () => number): Float32Array<ArrayBuffer> {
  const sound = new Float32Array(Math.floor(sampleRate * lengthS));
  for (let stone = 0; stone < STONES_PER_S * lengthS; stone++) {
    const start = Math.floor(random() * sound.length);
    const loud = 0.12 + 0.88 * random() ** 4; // many small stones, and now and then a big one
    const hz = (1500 - 1000 * loud) * (0.7 + 0.6 * random()); // big stones sound deeper
    const fadeS = 0.003 + 0.006 * loud;
    let dull = 0;
    for (let i = 0; i < LONGEST_KNOCK_S * sampleRate; i++) {
      const s = i / sampleRate;
      dull += 0.15 * (random() * 2 - 1 - dull); // the scrape of the stone, without its sharp edge
      const shape = Math.min(1, s / 0.001) * Math.exp(-s / fadeS);
      sound[(start + i) % sound.length]! += loud * shape * (0.5 * Math.sin(2 * Math.PI * hz * s) + 1.2 * dull);
    }
  }
  // Slow waves that fit a whole number of times, so that the end meets the start.
  for (let wave = 0; wave < 24; wave++) {
    const turns = Math.round((45 + 110 * random()) * lengthS);
    const from = random() * 2 * Math.PI;
    for (let i = 0; i < sound.length; i++) sound[i]! += 0.019 * Math.sin((2 * Math.PI * turns * i) / sound.length + from);
  }
  return sound;
}
