// SPDX-License-Identifier: AGPL-3.0-or-later
import type { TrainingCollection } from "../collection.ts";
import { EASY_DOES_IT } from "./easy-does-it.ts";
import { FIRST_WEEKS } from "./first-weeks.ts";
import { MOUNTAIN_LEGS } from "./mountain-legs.ts";
import { POP_THE_CORK } from "./pop-the-cork.ts";
import { RAISE_THE_ROOF } from "./raise-the-roof.ts";
import { SHORT_ON_TIME } from "./short-on-time.ts";
import { SLOW_COOKER } from "./slow-cooker.ts";
import { THE_BIG_DAY } from "./the-big-day.ts";
import { THE_LONG_BUILD } from "./the-long-build.ts";

/** The training that comes with the game, from easy to advanced. */
export const TRAINING: TrainingCollection[] = [
  FIRST_WEEKS, EASY_DOES_IT,
  SHORT_ON_TIME, RAISE_THE_ROOF, MOUNTAIN_LEGS, SLOW_COOKER,
  THE_LONG_BUILD, THE_BIG_DAY, POP_THE_CORK,
];
