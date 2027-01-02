// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { PostureChoice, sprintPower } from "../src/core/ride/posture.ts";

const calm = { speedMps: 8, powerW: 180, cadenceRpm: 85, gradientPercent: 0, isLeaning: false };
/** The posture after some seconds of the same riding. */
function after(choice: PostureChoice, seconds: number, now: Partial<typeof calm>) {
  let posture;
  for (let i = 0; i < seconds * 20; i++) posture = choice.next({ ...calm, ...now }, 0.05);
  return posture;
}

test("a sprint starts at a power that fits the rider", () => {
  expect(sprintPower(70, 200)).toBe(300);
  expect(sprintPower(70)).toBe(350);
});

test("the rider stands up to sprint, but not for one hard push, and sits down when it gets easier", () => {
  const choice = new PostureChoice(300);
  expect(after(choice, 0.3, { powerW: 500 })).toBe("seated");
  expect(after(choice, 5, {})).toBe("seated");
  expect(after(choice, 1, { powerW: 310 })).toBe("sprinting");
  expect(after(choice, 5, { powerW: 250 })).toBe("sprinting");
  expect(after(choice, 0.5, { powerW: 100 })).toBe("sprinting");
  expect(after(choice, 1, { powerW: 100 })).toBe("seated");
  after(choice, 1, { powerW: 400 });
  expect(after(choice, 0.1, { powerW: 0, cadenceRpm: 0 })).toBe("seated");
});

test("on a steep climb the rider stands up now and then", () => {
  const choice = new PostureChoice(300);
  expect(after(choice, 17, { gradientPercent: 8 })).toBe("seated");
  expect(after(choice, 3, { gradientPercent: 8 })).toBe("climbing");
  expect(after(choice, 7, { gradientPercent: 8 })).toBe("seated");
});

test("a slow bend is taken on the saddle, and a fast one just off it, until after the bend", () => {
  expect(after(new PostureChoice(300), 5, { speedMps: 6, powerW: 500, isLeaning: true })).toBe("seated");
  const choice = new PostureChoice(300);
  expect(after(choice, 5, { speedMps: 12, powerW: 500, isLeaning: true })).toBe("cornering");
  expect(after(choice, 0.3, { speedMps: 12 })).toBe("cornering");
  expect(after(choice, 1, { speedMps: 12 })).toBe("seated");
  expect(after(new PostureChoice(300), 1, { speedMps: 14, powerW: 0, cadenceRpm: 0, gradientPercent: -6, isLeaning: true })).toBe("cornering");
});

test("without pedalling the rider tucks on a fast descent, and puts a foot down when stopped", () => {
  const rolling = { powerW: 0, cadenceRpm: 0 };
  expect(after(new PostureChoice(300), 1, { ...rolling, speedMps: 14, gradientPercent: -6 })).toBe("tucked");
  expect(after(new PostureChoice(300), 1, { ...rolling, speedMps: 6, gradientPercent: -6 })).toBe("seated");
  expect(after(new PostureChoice(300), 1, { ...rolling, speedMps: 0 })).toBe("stopped");
});
