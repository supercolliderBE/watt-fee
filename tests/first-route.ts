// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Route } from "../src/core/route/route.ts";

/** A made-up route, for tests: a flat start, a rolling part, one climb and its descent. */
export const FIRST_ROUTE: Route = {
  format: "watt-fee-route",
  version: 1,
  id: "3f0c8a52-7d1e-4b6f-9a57-2f1d5c0e8b41",
  name: "Kettle Hill",
  seed: 7,
  generatorVersion: 1,
  setting: {},
  segments: [{
    id: "main",
    isLoop: true,
    points: [
      [325, -15, 20], [650, 25, 20], [960, 85, 29],
      [1220, 260, 21], [1365, 520, 32], [1300, 780, 38], [1105, 975, 56],
      [845, 1065, 77], [585, 1015, 95], [365, 885, 103], [170, 730, 90],
      [25, 545, 73], [-115, 390, 57], [-180, 195, 42], [-140, 45, 30], [0, 0, 20],
    ],
  }],
};
