// SPDX-License-Identifier: AGPL-3.0-or-later

// Sounds that belong to a place, worked out from noise and tones: cicadas, crickets, church bells and cowbells.

export const CICADAS_S = 6;
export const CRICKETS_S = 7;

/** A few cicadas, each of which scratches about 5 times per second. They fit in the recording a whole number of times, so that it can go round. */
export function cicadas(sampleRate: number): (i: number) => number {
  const all = [[29, 0.9, 0], [33, 0.6, 0.3], [26, 0.45, 0.7], [38, 0.3, 0.1]] as const; // how often in the whole, how loud, and when
  return (i) => {
    const part = i / (CICADAS_S * sampleRate);
    let loud = 0.05; // many more, far away
    for (const [times, strength, from] of all) {
      const at = (part * times + from) % 1;
      // It swells and ends at once.
      if (at < 0.62) loud += strength * (at / 0.62) ** 1.5 * (0.75 + 0.25 * Math.sin(2 * Math.PI * part * times * 23));
    }
    return loud * (Math.random() * 2 - 1);
  };
}

/** Crickets chirp three times in a row, and then wait. */
export function crickets(sampleRate: number): (i: number) => number {
  const all = [[11, 4300, 1, 0], [13, 4650, 0.6, 0.4], [9, 4050, 0.5, 0.7], [15, 4900, 0.25, 0.2]] as const; // how often, how high, how loud, and when
  return (i) => {
    const atS = i / sampleRate;
    let sum = 0;
    for (const [times, hz, strength, from] of all) {
      const sinceS = (((atS / CRICKETS_S) * times + from) % 1) * (CRICKETS_S / times);
      const chirp = sinceS / 0.045;
      if (chirp < 3) sum += strength * Math.sin(Math.PI * (chirp % 1)) ** 2 * Math.sin(2 * Math.PI * hz * atS);
    }
    return sum * 0.5;
  };
}

/** How often a bell strikes, how long it swings in between, and how long it rests after that. */
export const pealOf = (random: () => number) => ({ strikes: 5 + Math.floor(5 * random()), everyS: 1.9 + 0.2 * random(), restS: 30 + 30 * random() });

// The tones of a church bell, compared to the one that people hear: how high, how loud, and how long they last. The minor third makes it sound like a bell.
const BELL_TONES = [[0.5, 0.5, 7], [1, 0.9, 5], [1.2, 0.6, 3.6], [1.5, 0.3, 2.6], [2, 0.8, 2.4], [2.52, 0.25, 1.3], [3.01, 0.3, 1], [4.17, 0.16, 0.6], [5.43, 0.08, 0.35]] as const;
const COWBELL_TONES = [[1, 1, 0.45], [1.52, 0.7, 0.3], [2.64, 0.45, 0.18], [3.9, 0.25, 0.1]] as const;

function strike(context: BaseAudioContext, output: AudioNode, hz: number, loud: number, tones: readonly (readonly [high: number, loud: number, lastsS: number])[]): void {
  const from = context.currentTime + 0.02;
  tones.forEach(([high, strength, lastsS]) => {
    const voice = new OscillatorNode(context, { frequency: hz * high });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(loud * strength, from + 0.006);
    gain.gain.exponentialRampToValueAtTime((loud * strength) / 500, from + lastsS);
    voice.connect(gain).connect(output);
    voice.start(from);
    voice.stop(from + lastsS);
    voice.onended = () => gain.disconnect();
  });
}

/** One strike of a bell. */
export const playBell = (context: BaseAudioContext, output: AudioNode, hz: number, loud: number): void => strike(context, output, hz, loud, BELL_TONES);

/** One clonk of one of the cows in a herd, each with its own bell and place. */
export function playCowbell(context: BaseAudioContext, output: AudioNode, loud: number, random: () => number): void {
  const cow = Math.floor(random() * 6);
  const side = new StereoPannerNode(context, { pan: [-0.7, 0.5, -0.2, 0.8, 0.1, -0.5][cow]! });
  side.connect(output);
  strike(context, side, [540, 610, 455, 720, 660, 505][cow]!, loud * (0.3 + 0.7 * random()), COWBELL_TONES);
  setTimeout(() => side.disconnect(), 1000);
}
