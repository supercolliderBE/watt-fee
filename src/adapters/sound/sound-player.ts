// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RideSounds } from "../../core/ride/ride-sounds.ts";
import { playCheering } from "./cheering.ts";
import { load, SoundMix } from "./sound-mix.ts";
import { playPop, playStage, type StageSound } from "./stage-sounds.ts";

/** Plays the sounds of a ride. A browser only allows sound after the rider clicks or presses a key, so it waits for that. */
export class SoundPlayer {
  private volume: number;
  private playing: { context: AudioContext; loud: GainNode; mix: SoundMix; cheering: AudioBuffer | undefined } | undefined;
  private stopCheers: (() => void) | undefined;

  constructor(volume: number, onProblem: (error: unknown) => void) {
    this.volume = volume;
    const start = () => {
      window.removeEventListener("click", start, true);
      window.removeEventListener("keydown", start, true);
      try {
        const context = new AudioContext();
        const loud = context.createGain();
        loud.gain.value = loudness(this.volume);
        loud.connect(context.createDynamicsCompressor()).connect(context.destination); // keeps the loudest moments clean
        const playing: typeof this.playing = { context, loud, mix: new SoundMix(context, loud, onProblem), cheering: undefined };
        this.playing = playing;
        load(context, new URL("./recordings/cheering.mp3", import.meta.url)).then((recording) => (playing.cheering = recording), onProblem);
        this.playOrWait();
      } catch (error) {
        onProblem(error);
      }
    };
    window.addEventListener("click", start, true);
    window.addEventListener("keydown", start, true);
    document.addEventListener("visibilitychange", () => this.playOrWait());
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.playing?.loud.gain.setTargetAtTime(loudness(volume), this.playing.context.currentTime, 0.05);
    this.playOrWait();
  }

  /** Call it for each picture of the ride. */
  update(sounds: RideSounds, elapsedS: number): void {
    if (this.playing?.context.state === "running") this.playing.mix.update(sounds, elapsedS);
  }

  /** People cheer for so many seconds. */
  cheer(lastsS: number): void {
    this.stopCheering();
    const { playing } = this;
    if (playing?.cheering && playing.context.state === "running") this.stopCheers = playCheering(playing.context, playing.loud, playing.cheering, lastsS);
  }

  stopCheering(): void {
    this.stopCheers?.();
    this.stopCheers = undefined;
  }

  /** One of the last seconds before a new stage of a training program. */
  pop(left: number): void {
    if (this.playing?.context.state === "running") playPop(this.playing.context, this.playing.loud, left);
  }

  stage(sound: StageSound): void {
    if (this.playing?.context.state === "running") playStage(this.playing.context, this.playing.loud, sound);
  }

  /** While the page is hidden the ride waits, so its sounds wait too. */
  private playOrWait(): void {
    const { playing } = this;
    void (document.hidden || this.volume === 0 ? playing?.context.suspend() : playing?.context.resume());
  }
}

/** Ears need more than twice the power to hear something as twice as loud. */
const loudness = (volume: number) => volume ** 2;
