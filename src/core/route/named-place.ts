// SPDX-License-Identifier: AGPL-3.0-or-later

/** Something near a route that has a name, in the metres of that route. */
export interface NamedPlace {
  kind: "city" | "town" | "village" | "hamlet" | "quarter" | "pass" | "peak";
  /** As people write it there. Places with two languages have both: "Canazei - Cianacei". */
  name: string;
  /** In our letters, if `name` is in others. */
  latin?: string;
  irish?: string;
  east: number;
  north: number;
}
