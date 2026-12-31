// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { legAt } from "../src/ui/loading-screen.ts";

test("the legs keep their length all the way round, and the knee points forward", () => {
  for (let turn = 0; turn < 2 * Math.PI; turn += 0.1) {
    const [hip, knee, foot] = legAt(turn).split(" ").map((place) => place.split(",").map(Number) as [number, number]);
    const far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    expect(far(hip!, knee!)).toBeCloseTo(19, 0);
    expect(far(knee!, foot!)).toBeCloseTo(19, 0);
    expect(knee![0]).toBeGreaterThan((hip![0] + foot![0]) / 2);
  }
});
