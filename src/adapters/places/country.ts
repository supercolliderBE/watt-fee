// SPDX-License-Identifier: AGPL-3.0-or-later
import { emojiFlag, iso1A2Code } from "@rapideditor/country-coder";

const names = new Intl.DisplayNames("en", { type: "region" });

/** The country at a place, such as "Italy". The borders are part of the app, so nobody is asked about the place. */
export function countryAt(latitude: number, longitude: number): string | undefined {
  if (latitude > 74 && latitude < 81 && longitude > 10 && longitude < 34) return "Svalbard"; // a part of Norway, but another world
  const code = iso1A2Code([longitude, latitude]);
  return code ? names.of(code) : undefined;
}

/** The flag of the country at a place, as an emoji. Windows shows the two letters of the country instead. */
export function flagAt(latitude: number, longitude: number): string | undefined {
  return emojiFlag([longitude, latitude]) ?? undefined;
}
