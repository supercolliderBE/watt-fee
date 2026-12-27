// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RideSounds } from "../../core/ride/ride-sounds.ts";
import { gravelSound } from "./gravel.ts";
import { birdSong, type Note } from "./bird-song.ts";

const NOISE_S = 5; // long enough that nobody hears it start again
const TEETH = 24; // clicks of the freewheel in one turn of the wheel
const [TYRES, COBBLES, GRAVEL, WIND, FREEWHEEL, BIRD] = [0.7, 2.4, 1.2, 1, 1.6, 0.25]; // how loud each is, compared to the others
const FOLLOW_S = 0.15; // sounds follow the ride smoothly
const BIRD_EVERY_S = 3; // on average, where there are most birds
const LONGEST_WAIT_S = 0.1; // so that a page that was hidden does not catch up on its birds

/** Makes the sounds of a ride. Nothing is a recording: it is all worked out from noise and whistles. */
export class SoundMix {
  private context: BaseAudioContext;
  private output: AudioNode;
  private noise: AudioBuffer;
  private tyres: { gain: GainNode; filter: BiquadFilterNode };
  private cobbles: { gain: GainNode; filter: BiquadFilterNode };
  private gravel: { gain: GainNode; source: AudioBufferSourceNode };
  private wind: { gain: GainNode; filter: BiquadFilterNode };
  private freewheel: { gain: GainNode; source: AudioBufferSourceNode };
  private untilBirdS = 1;

  constructor(context: BaseAudioContext, output: AudioNode) {
    this.context = context;
    this.output = output;
    this.noise = this.buffer(NOISE_S, () => Math.random() * 2 - 1);
    this.tyres = this.hiss("lowpass", 0.5);
    this.wind = this.hiss("lowpass", 0.7);
    this.cobbles = this.hiss("bandpass", 1.2); // a deep rumble
    const stones = this.buffer(NOISE_S, () => 0);
    stones.copyToChannel(gravelSound(context.sampleRate, NOISE_S, Math.random), 0);
    const gravel = this.loop(stones);
    const gravelGain = this.gain(this.output);
    gravel.connect(gravelGain);
    this.gravel = { gain: gravelGain, source: gravel };

    // One turn of the wheel. Played faster, the clicks come faster, and the filters keep their tone the same.
    const everySamples = Math.floor(context.sampleRate / TEETH);
    const clicks = this.buffer(1, (i) => (i % everySamples < 6 ? 0.7 + 0.3 * Math.sin(i) : 0));
    const source = this.loop(clicks);
    const gain = this.gain(this.output);
    source.connect(this.filter("bandpass", 3600, 3)).connect(gain);
    this.freewheel = { gain, source };
  }

  /** `elapsedS` is the time since the last update. */
  update({ tyres, cobbles, gravel, wind, freewheelTurns, birds }: RideSounds, elapsedS: number): void {
    this.follow(this.tyres.gain.gain, TYRES * Math.sqrt(tyres));
    this.follow(this.tyres.filter.frequency, 450 + 900 * tyres);
    this.follow(this.cobbles.gain.gain, COBBLES * Math.sqrt(cobbles));
    this.follow(this.cobbles.filter.frequency, 70 + 130 * cobbles);
    this.follow(this.gravel.gain.gain, GRAVEL * Math.sqrt(gravel));
    this.follow(this.gravel.source.playbackRate, 0.75 + 0.5 * gravel); // much more would change how the stones sound
    // Gusts, which never come at the same moments.
    const now = this.context.currentTime;
    const gust = 1 + 0.25 * Math.sin(now * 0.9) + 0.2 * Math.sin(now * 2.3 + 1);
    this.follow(this.wind.gain.gain, WIND * wind * gust);
    this.follow(this.wind.filter.frequency, 250 + 500 * wind * gust);
    this.follow(this.freewheel.gain.gain, freewheelTurns > 0 ? FREEWHEEL : 0);
    if (freewheelTurns > 0) this.follow(this.freewheel.source.playbackRate, freewheelTurns);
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
    source.start(0, Math.random() * buffer.duration); // or the tyres and the wind would be the same noise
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
