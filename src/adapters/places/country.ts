// SPDX-License-Identifier: AGPL-3.0-or-later
import { iso1A2Code } from "@rapideditor/country-coder";

const names = new Intl.DisplayNames("en", { type: "region" });

/** The country at a place, such as "Italy". The borders are part of the app, so nobody is asked about the place. */
export function countryAt(latitude: number, longitude: number): string | undefined {
  const code = iso1A2Code([longitude, latitude]);
  return code ? names.of(code) : undefined;
}
