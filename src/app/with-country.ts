// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Route } from "../core/route/route.ts";

/** Adds the country to a route that does not say it: one of the rider. The borders of all countries are large, so they are only loaded for this. */
export async function withCountry(route: Route): Promise<Route> {
  const { location } = route;
  if (!location || location.country) return route;
  const { countryAt, flagAt } = await import("../adapters/places/country.ts");
  return { ...route, location: { ...location, country: countryAt(location.latitude, location.longitude), flag: flagAt(location.latitude, location.longitude) } };
}
