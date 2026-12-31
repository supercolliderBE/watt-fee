// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { faq } from "../src/ui/faq.ts";
import { HEALTH } from "../src/ui/health.ts";

test("the questions and answers, on the first page and in the menu, tell everything about riding safely", () => {
  for (const tag of ["h3", "b"] as const) for (const text of Object.values(HEALTH)) expect(faq(tag)).toContain(text);
});
