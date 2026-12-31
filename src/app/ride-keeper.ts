// SPDX-License-Identifier: AGPL-3.0-or-later
import { writeFitRide } from "../adapters/files/fit-ride.ts";
import { RideRecorder, type RideSample, type SavedRide, summaryOf } from "../core/ride/ride-recorder.ts";

export const SHORTEST_RIDE_S = 10;
const SAVE_EVERY_MS = 10_000; // a crash loses no more than this
const SHARE_EVERY_MS = 30_000;

interface Places {
  /** Keeps a ride in this browser, in place of what was kept of it before. */
  save(ride: SavedRide): Promise<void>;
  /** Puts it in the shared folder, if there is one. */
  share: ((ride: SavedRide) => Promise<void>) | undefined;
  /** Saving did not work. Called once, until it works again. */
  failed(error: unknown): void;
}

/** Records the ride of this moment, and keeps it while it goes on. */
export class RideKeeper {
  readonly id = crypto.randomUUID();
  routeName = "";
  workoutName: string | undefined;
  /** Whether some of it was ridden with the pretend trainer. */
  isPretend = false;
  /** The rider deleted it, so it must not be saved again. */
  isDeleted = false;
  couldNotSave = false;
  private readonly recorder = new RideRecorder();
  private readonly places: Places;
  private savedAt = -Infinity;
  private savedSamples = 0;
  private sharedAt = -Infinity;
  private sharedSamples = 0;

  constructor(places: Places) {
    this.places = places;
  }

  get samples(): readonly RideSample[] {
    return this.recorder.samples;
  }

  /** The ride so far, also if the browser does not keep it. Undefined while it is very short. */
  get ride(): SavedRide | undefined {
    const { id, routeName, workoutName, isPretend, recorder: { samples } } = this;
    return samples.length < SHORTEST_RIDE_S ? undefined : { id, routeName, workoutName, isPretend, summary: summaryOf(samples), fit: writeFitRide(samples) };
  }

  /** Adds a moment, and saves now and then. */
  add(sample: RideSample, now: number): void {
    this.recorder.add(sample);
    if (now - this.savedAt < SAVE_EVERY_MS) return;
    this.savedAt = now;
    void this.keep();
  }

  /** `isEnd` also shares it at once. */
  async keep(isEnd = false): Promise<void> {
    if (this.isDeleted) return;
    const { places, recorder: { samples } } = this;
    if (places.share && samples.length >= SHORTEST_RIDE_S && samples.length !== this.sharedSamples && (isEnd || performance.now() - this.sharedAt >= SHARE_EVERY_MS)) {
      this.sharedAt = performance.now();
      this.sharedSamples = samples.length;
      void places.share(this.ride!);
    }
    if (samples.length < SHORTEST_RIDE_S || samples.length === this.savedSamples) return;
    this.savedSamples = samples.length;
    try {
      await places.save(this.ride!);
      this.couldNotSave = false;
    } catch (error) {
      this.savedSamples = 0;
      if (!this.couldNotSave) places.failed(error);
      this.couldNotSave = true;
    }
  }
}
