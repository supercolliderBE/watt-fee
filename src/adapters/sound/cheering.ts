// SPDX-License-Identifier: AGPL-3.0-or-later

const LOUD = 0.6;
const [FADE_IN_S, FADE_OUT_S] = [1.2, 2.5];
const STOP_S = 0.6; // when the rider closes the prize
const LONGEST_S = 18; // of the recording

/** People beside the road who cheer and clap, from a recording. Fades in and out. Returns a function that ends it earlier. */
export function playCheering(context: BaseAudioContext, output: AudioNode, recording: AudioBuffer, lastsS: number): () => void {
  const from = context.currentTime + 0.05;
  const until = from + Math.min(LONGEST_S, lastsS);
  const people = new AudioBufferSourceNode(context, { buffer: recording });
  const gain = new GainNode(context, { gain: 0 });
  gain.gain.setValueAtTime(0, from);
  gain.gain.linearRampToValueAtTime(LOUD, from + FADE_IN_S);
  gain.gain.setValueAtTime(LOUD, until - FADE_OUT_S);
  gain.gain.linearRampToValueAtTime(0, until);
  const early = new GainNode(context); // of its own, so that it can end in the middle of another fade
  people.connect(gain).connect(early).connect(output);
  people.start(from);
  people.stop(until);
  people.onended = () => early.disconnect();
  return () => {
    early.gain.setTargetAtTime(0, context.currentTime, STOP_S / 3);
  };
}
