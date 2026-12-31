// SPDX-License-Identifier: AGPL-3.0-or-later
import type { SoundPlayer } from "../adapters/sound/sound-player.ts";
import { juryScore, type Occasion, prizeFor, type Trophy } from "../core/ride/prize.ts";
import { type RideSample, summaryOf } from "../core/ride/ride-recorder.ts";
import type { Ride } from "../core/ride/ride.ts";
import { shareOf } from "../core/route/surface.ts";
import type { RideView } from "../render/ride-view.ts";
import { showPrize } from "../ui/prize-card.ts";
import type { treatsOf } from "../world/roadside.ts";

const PRIZE_MS: Record<Occasion, number> = { route: 12_000, ride: 12_000, test: 12_000, week: 14_000, collection: 18_000 };
const SPECIAL_SURFACE = 0.15; // so much of a road has to be cobbles or gravel to be known for it

export interface Feat {
  occasion: Occasion;
  name: string;
  trophy?: Trophy | undefined;
  /** Whether it was an FTP test, which has a jury. */
  isTest?: boolean;
}

/** Snacks fall from the sky, and there is a daft prize. The menu would hide that, so it waits for `isOver`. */
export function party(
  { occasion, name, trophy, isTest }: Feat, { ride, view, samples, player, snacks }: { ride: Ride; view: RideView; samples: readonly RideSample[]; player: SoundPlayer; snacks: ReturnType<typeof treatsOf> }, isOver: () => void,
): void {
  if (samples.length === 0) return isOver();
  const score = isTest ? juryScore(Math.random) : undefined;
  const special = (["cobbles", "gravel"] as const).find((kind) => shareOf(ride.surfaces, kind, ride.road.lengthM) > SPECIAL_SURFACE);
  const prize = prizeFor({ occasion, name, summary: summaryOf(samples), surface: special ?? "tarmac", snacks, trophy, score }, Math.random);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) view.celebrate({ occasion, snacks, trophy: trophy?.shape, score });
  player.cheer(PRIZE_MS[occasion] / 1000);
  showPrize(document.body, prize, PRIZE_MS[occasion], () => {
    view.stopParty();
    player.stopCheering();
    isOver();
  });
}
