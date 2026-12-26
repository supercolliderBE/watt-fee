// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { DISPLAY_NAME } from "../src/core/name";

test("the app has its display name", () => {
  expect(DISPLAY_NAME).toBe("Watt Fee?");
});
