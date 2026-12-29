// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { LIMITS } from "../src/core/trainer.ts";
import { LONGEST_M } from "../src/core/route/track.ts";
import { CONTACT, faq, FAQ, testers } from "../src/ui/faq.ts";

test("each way to get in touch opens a form that exists", () => {
  for (const [form] of CONTACT) {
    expect(existsSync(`.github/ISSUE_TEMPLATE/${form}.yml`)).toBe(true);
    expect(faq("b")).toContain(`issues/new?template=${form}.yml`);
  }
});

test("each link to a place on the start page leads somewhere", () => {
  const page = testers + readFileSync("src/ui/start.ts", "utf8") + readFileSync("src/ui/desktop-app.ts", "utf8") + faq("h3");
  for (const [, place] of page.matchAll(/href="#([a-z-]+)"/g)) expect(page).toContain(`id="${place}"`);
});

test("a link in an answer never ends the ride", () => {
  for (const [link] of faq("b").matchAll(/<a [^>]*>/g)) expect(link).toContain('target="_blank"');
});

test("the answers give the limits that the game really has", () => {
  const answers = FAQ.flatMap(({ questions }) => questions.map(([, answer]) => answer)).join("");
  expect(answers).toContain(`more than ${LIMITS.powerW.max} W`);
  expect(answers).toContain(`500 m to ${LONGEST_M / 1000} km`);
});
