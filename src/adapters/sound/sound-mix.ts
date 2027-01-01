// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RideSounds } from "../../core/ride/ride-sounds.ts";
import { birdSong, type Note } from "./bird-song.ts";
import { CICADAS_S, cicadas, CRICKETS_S, crickets, pealOf, playBell, playCowbell } from "./place-sounds.ts";
import { SurfaceSound } from "./surface-sound.ts";

const NOISE_S = 5; // long enough that nobody hears it start again
const TEETH = 24; // clicks of the freewheel in one turn of the wheel
const [TARMAC, COBBLES, GRAVEL, WIND, FREEWHEEL, BIRD, RAIN] = [0.7, 1, 1, 1, 1.6, 0.25, 0.75]; // how loud each is, compared to the others
const [CICADAS, CRICKETS, BELL, COWBELL] = [0.16, 0.08, 0.12, 0.07];
const FOLLOW_S = 0.15; // sounds follow the ride smoothly
const BIRD_EVERY_S = 3; // on average, where there are most birds
const CHURCH_HZ = 330; // larger and deeper bells swing more slowly than this one
const LONGEST_WAIT_S = 0.1; // so that a page that was hidden does not catch up on its birds

/** Makes the sounds of a ride. The road and the rain are recordings, and the rest is worked out from noise and whistles. */
export class SoundMix {
  private context: BaseAudioContext;
  private output: AudioNode;
  private noise: AudioBuffer;
  private tarmac: SurfaceSound;
  private cobbles: SurfaceSound;
  private gravel: SurfaceSound;
  private rain: SurfaceSound;
  private wind: { gain: GainNode; filter: BiquadFilterNode };
  private freewheel: { gain: GainNode; source: AudioBufferSourceNode };
  private cicadas: GainNode;
  private crickets: GainNode;
  private untilBirdS = 1;
  private untilBellS = 2;
  /** How often the bell still strikes before it rests. */
  private strikes = pealOf(Math.random).strikes;
  private untilCowbellS = 1;

  constructor(context: BaseAudioContext, output: AudioNode, onProblem: (error: unknown) => void) {
    this.context = context;
    this.output = output;
    this.noise = this.buffer(NOISE_S, () => Math.random() * 2 - 1);
    this.wind = this.hiss("lowpass", 0.7);
    const road = (address: URL) => new SurfaceSound(context, output, load(context, address), onProblem);
    this.tarmac = road(new URL("./recordings/tarmac.mp3", import.meta.url));
    this.cobbles = road(new URL("./recordings/cobbles.mp3", import.meta.url));
    this.gravel = road(new URL("./recordings/gravel.mp3", import.meta.url));
    this.rain = road(new URL("./recordings/rain.mp3", import.meta.url));

    this.cicadas = this.gain(output);
    this.loop(this.buffer(CICADAS_S, cicadas(context.sampleRate))).connect(this.filter("bandpass", 4800, 1.6)).connect(this.cicadas);
    this.crickets = this.gain(output);
    this.loop(this.buffer(CRICKETS_S, crickets(context.sampleRate))).connect(this.crickets);

    // One turn of the wheel. Played faster, the clicks come faster, and the filters keep their tone the same.
    const everySamples = Math.floor(context.sampleRate / TEETH);
    const clicks = this.buffer(1, (i) => (i % everySamples < 6 ? 0.7 + 0.3 * Math.sin(i) : 0));
    const source = this.loop(clicks);
    const gain = this.gain(this.output);
    source.connect(this.filter("bandpass", 3600, 3)).connect(gain);
    this.freewheel = { gain, source };
  }

  /** `elapsedS` is the time since the last update. */
  update({ tarmac, cobbles, gravel, wind, freewheelTurns, birds, rain, bells, bellHz, cicadas, crickets, cowbells }: RideSounds, elapsedS: number): void {
    this.tarmac.update(TARMAC * Math.sqrt(tarmac), tarmac);
    this.cobbles.update(COBBLES * Math.sqrt(cobbles), cobbles);
    this.gravel.update(GRAVEL * Math.sqrt(gravel), gravel);
    this.rain.update(RAIN * rain, 0.5);
    // Gusts, which never come at the same moments.
    const now = this.context.currentTime;
    const gust = 1 + 0.25 * Math.sin(now * 0.9) + 0.2 * Math.sin(now * 2.3 + 1);
    this.follow(this.wind.gain.gain, WIND * wind * gust);
    this.follow(this.wind.filter.frequency, 250 + 500 * wind * gust);
    this.follow(this.freewheel.gain.gain, freewheelTurns > 0 ? FREEWHEEL : 0);
    if (freewheelTurns > 0) this.follow(this.freewheel.source.playbackRate, freewheelTurns);
    this.follow(this.cicadas.gain, CICADAS * cicadas);
    this.follow(this.crickets.gain, CRICKETS * crickets);
    // While there is no church, the next peal waits.
    this.untilBellS = Math.max(0, this.untilBellS - elapsedS);
    if (this.untilBellS === 0 && bells > 0) {
      playBell(this.context, this.output, bellHz, BELL * bells ** 1.5);
      const { strikes, everyS, restS } = pealOf(Math.random);
      this.untilBellS = --this.strikes > 0 ? everyS * (CHURCH_HZ / bellHz) ** 0.5 : restS;
      if (this.strikes <= 0) this.strikes = strikes;
    }
    this.untilCowbellS = Math.max(0, this.untilCowbellS - elapsedS);
    if (this.untilCowbellS === 0 && cowbells > 0) {
      playCowbell(this.context, this.output, COWBELL * cowbells, Math.random);
      this.untilCowbellS = 0.1 + 0.9 * Math.random() ** 2;
    }
    this.untilBirdS -= Math.min(LONGEST_WAIT_S, elapsedS) * birds;
    if (this.untilBirdS <= 0) {
      this.untilBirdS = BIRD_EVERY_S * (0.3 + 1.4 * Math.random());
      this.sing(birdSong(Math.random));
    }
  }

  /** A bird somewhere around the rider, close by or far away. */
  private sing(notes: Note[]): void {
    const near = Math.random() ** 1.5;
    const side = this.context.createStereoPanner();
    side.pan.value = Math.random() * 1.6 - 0.8;
    side.connect(this.output);
    const distance = this.filter("lowpass", 2500 + 6000 * near, 0.5); // the highest tones do not come far
    distance.connect(side);
    const loud = BIRD * (0.2 + 0.8 * near);
    for (const { atS, lengthS, fromHz, toHz } of notes) {
      const startS = this.context.currentTime + 0.02 + atS;
      const whistle = this.context.createOscillator();
      const gain = this.gain(distance);
      whistle.frequency.setValueAtTime(fromHz, startS);
      whistle.frequency.exponentialRampToValueAtTime(toHz, startS + lengthS);
      gain.gain.setValueAtTime(0, startS);
      gain.gain.linearRampToValueAtTime(loud, startS + lengthS * 0.25);
      gain.gain.linearRampToValueAtTime(0, startS + lengthS);
      whistle.connect(gain);
      whistle.start(startS);
      whistle.stop(startS + lengthS);
    }
  }

  private follow(param: AudioParam, value: number): void {
    param.setTargetAtTime(value, this.context.currentTime, FOLLOW_S);
  }

  private hiss(type: BiquadFilterType, sharpness: number) {
    const filter = this.filter(type, 300, sharpness);
    const gain = this.gain(this.output);
    this.loop(this.noise).connect(filter).connect(gain);
    return { gain, filter };
  }

  private loop(buffer: AudioBuffer): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  private filter(type: BiquadFilterType, hz: number, sharpness: number): BiquadFilterNode {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = sharpness;
    return filter;
  }

  /** Silent until it is set. */
  private gain(to: AudioNode): GainNode {
    const gain = this.context.createGain();
    gain.gain.value = 0;
    gain.connect(to);
    return gain;
  }

  private buffer(lengthS: number, valueAt: (i: number) => number): AudioBuffer {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(1, lengthS * sampleRate, sampleRate);
    buffer.getChannelData(0).forEach((_, i, data) => (data[i] = valueAt(i)));
    return buffer;
  }
}

export async function load(context: BaseAudioContext, address: URL): Promise<AudioBuffer> {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`The sound ${address.pathname} could not be loaded (${answer.status})`);
  return context.decodeAudioData(await answer.arrayBuffer());
}
