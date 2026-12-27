// SPDX-License-Identifier: AGPL-3.0-or-later

const FADE_S = 0.5;
const [SHORTEST_S, LONGEST_S] = [1.4, 2.8]; // of a piece, with both its fades
const AHEAD_S = 0.3; // pieces are planned a little early, so that a slow picture leaves no gap
const FOLLOW_S = 0.15;
// Together these keep two pieces that overlap as loud as one.
const FADE_IN = Float32Array.from({ length: 32 }, (_, i) => Math.sin((i / 31) * (Math.PI / 2)));
const FADE_OUT = FADE_IN.toReversed();

export interface Piece { fromS: number; lengthS: number; rate: number }

/** A random piece of a recording, never close to where the last one started. */
export function nextPiece(recordingS: number, last: Piece | undefined, random: () => number): Piece {
  const lengthS = SHORTEST_S + (LONGEST_S - SHORTEST_S) * random();
  const rate = 0.93 + 0.14 * random();
  const room = recordingS - LONGEST_S * 1.4; // a piece that is played faster needs more of the recording
  const apart = room / 5;
  const fromS = last ? (last.fromS + apart + random() * (room - 2 * apart)) % room : random() * room;
  return { fromS, lengthS, rate };
}

/** The sound of tyres on one kind of road, or of rain: random pieces of a recording that fade into each other, so that it never repeats. */
export class SurfaceSound {
  private context: BaseAudioContext;
  private gain: GainNode;
  private recording: AudioBuffer | undefined;
  private last: Piece | undefined;
  private nextAtS = 0;

  constructor(context: BaseAudioContext, output: AudioNode, recording: Promise<AudioBuffer>, onProblem: (error: unknown) => void) {
    this.context = context;
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(output);
    recording.then((buffer) => (this.recording = buffer), onProblem);
  }

  /** `speed` from 0 to 1. A faster wheel sounds a little higher. */
  update(loud: number, speed: number): void {
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(loud, now, FOLLOW_S);
    if (loud === 0 || !this.recording || now + AHEAD_S < this.nextAtS) return;
    const piece = nextPiece(this.recording.duration, this.last, Math.random);
    const startS = Math.max(now + 0.01, this.nextAtS);
    const source = this.context.createBufferSource();
    const fade = this.context.createGain();
    source.buffer = this.recording;
    source.playbackRate.value = piece.rate * (0.85 + 0.3 * speed);
    fade.gain.setValueCurveAtTime(FADE_IN, startS, FADE_S);
    fade.gain.setValueCurveAtTime(FADE_OUT, startS + piece.lengthS - FADE_S, FADE_S);
    source.connect(fade).connect(this.gain);
    source.start(startS, piece.fromS);
    source.stop(startS + piece.lengthS);
    this.last = piece;
    this.nextAtS = startS + piece.lengthS - FADE_S;
  }
}
