// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { withoutBluetooth } from "../src/ui/no-bluetooth.ts";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Safari/605.1.15";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0 Mobile/15E148 Safari/604.1";

test("each browser without Bluetooth gets the advice that helps there", () => {
  expect(withoutBluetooth({ userAgent: MAC, maxTouchPoints: 0 })).toContain("You are using Safari");
  expect(withoutBluetooth({ userAgent: FIREFOX, maxTouchPoints: 0 })).toContain("You are using Firefox");
  expect(withoutBluetooth({ userAgent: MAC, maxTouchPoints: 0 })).toContain("#mac");
  expect(withoutBluetooth({ userAgent: FIREFOX, maxTouchPoints: 0 })).toContain("#windows");
  expect(withoutBluetooth({ userAgent: LINUX, maxTouchPoints: 0 })).not.toMatch(/#mac|#windows/); // there is no app for Linux yet
  for (const [userAgent, maxTouchPoints] of [[MAC, 5], [PHONE, 5]] as const) expect(withoutBluetooth({ userAgent, maxTouchPoints })).toContain("You need a computer");
  expect(withoutBluetooth({ userAgent: "Something else", maxTouchPoints: 0 })).toContain("This browser does not");
});
