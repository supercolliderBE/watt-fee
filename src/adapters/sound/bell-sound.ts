// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Bell } from "../../core/ride/ride-sounds.ts";

/** Recordings of real bells. A church has more than one. */
const RECORDINGS: Record<Bell, readonly URL[]> = {
  church: [new URL("./recordings/church-bell.mp3", import.meta.url), new URL("./recordings/church-bells.mp3", import.meta.url)],
  temple: [new URL("./recordings/temple-bell.mp3", import.meta.url)],
};
const LOUD = 0.5;
const [FAR_HZ, NEAR_HZ] = [900, 9000]; // the highest tones do not come far
const [FIRST_S, REST_S, REST_MORE_S] = [2, 30, 30];
const FOLLOW_S = 0.3;

/** How long bells rest after they rang. */
export const restS = (random: () => number): number => REST_S + REST_MORE_S * random();

/** Bells that ring now and then while the rider is near them, louder and clearer from close by. */
export class BellSound {
  private context: BaseAudioContext;
  private gain: GainNode;
  private air: BiquadFilterNode;
  private load: (address: URL) => Promise<AudioBuffer>;
  private onProblem: (error: unknown) => void;
  private waitS = FIRST_S;
  /** While a recording loads or plays. */
  private isBusy = false;

  constructor(context: BaseAudioContext, output: AudioNode, load: (address: URL) => Promise<AudioBuffer>, onProblem: (error: unknown) => void) {
    this.context = context;
    this.load = load;
    this.onProblem = onProblem;
    this.gain = new GainNode(context, { gain: 0 });
    this.air = new BiquadFilterNode(context, { type: "lowpass", frequency: FAR_HZ, Q: 0.3 });
    this.air.connect(this.gain).connect(output);
  }

  /** `near` goes from 0, too far to hear, to 1, beside the church. */
  update(bell: Bell | undefined, near: number, elapsedS: number): void {
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(LOUD * near ** 1.5, now, FOLLOW_S);
    this.air.frequency.setTargetAtTime(FAR_HZ * (NEAR_HZ / FAR_HZ) ** near, now, FOLLOW_S);
    if (this.isBusy) return;
    this.waitS = Math.max(0, this.waitS - elapsedS);
    if (this.waitS === 0 && bell && near > 0) void this.ring(bell);
  }

  /** Recordings load when they are first needed: many roads have no church. */
  private async ring(bell: Bell): Promise<void> {
    this.isBusy = true;
    this.waitS = restS(Math.random);
    const choice = RECORDINGS[bell];
    try {
      const buffer = await this.load(choice[Math.floor(Math.random() * choice.length)]!);
      const source = new AudioBufferSourceNode(this.context, { buffer });
      source.connect(this.air);
      source.onended = () => {
        source.disconnect();
        this.isBusy = false;
      };
      source.start();
    } catch (error) {
      this.onProblem(error); // and it stays quiet, without asking again and again
    }
  }
}
