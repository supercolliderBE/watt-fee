// SPDX-License-Identifier: AGPL-3.0-or-later

/** What a new stage of a training program sounds like. */
export type StageSound = "up" | "down" | "bell";

function tone(context: BaseAudioContext, output: AudioNode, { fromHz, toHz, startS, lastsS, loud, type = "sine", wobble = 0 }: { fromHz: number; toHz: number; startS: number; lastsS: number; loud: number; type?: OscillatorType; wobble?: number }): void {
  const from = context.currentTime + 0.02 + startS;
  const voice = new OscillatorNode(context, { type, frequency: fromHz });
  voice.frequency.setValueAtTime(fromHz, from);
  voice.frequency.exponentialRampToValueAtTime(toHz, from + lastsS);
  const gain = new GainNode(context, { gain: 0 });
  gain.gain.setValueAtTime(0, from);
  gain.gain.linearRampToValueAtTime(loud, from + 0.012);
  gain.gain.exponentialRampToValueAtTime(loud / 200, from + lastsS);
  voice.connect(gain).connect(output);
  if (wobble > 0) {
    const shake = new OscillatorNode(context, { frequency: 7 });
    shake.connect(new GainNode(context, { gain: wobble })).connect(voice.frequency);
    shake.start(from);
    shake.stop(from + lastsS);
  }
  voice.start(from);
  voice.stop(from + lastsS);
  voice.onended = () => gain.disconnect();
}

/** A bubble that pops, higher each time. */
export function playPop(context: BaseAudioContext, output: AudioNode, left: number): void {
  const hz = 300 * 1.26 ** (3 - left);
  tone(context, output, { fromHz: hz, toHz: hz * 2.4, startS: 0, lastsS: 0.13, loud: 0.5 });
}

/** A slide whistle up for a harder stage and down for an easier one, or the bell of a bicycle. */
export function playStage(context: BaseAudioContext, output: AudioNode, sound: StageSound): void {
  if (sound === "bell") {
    for (const startS of [0, 0.17]) for (const [hz, loud] of [[2090, 0.16], [3310, 0.09], [5230, 0.05]] as const) tone(context, output, { fromHz: hz, toHz: hz * 0.998, startS, lastsS: 0.7, loud });
    return;
  }
  const [low, high] = [480, 1350];
  tone(context, output, { fromHz: sound === "up" ? low : high, toHz: sound === "up" ? high : low, startS: 0, lastsS: 0.6, loud: 0.26, type: "triangle", wobble: 14 });
}
