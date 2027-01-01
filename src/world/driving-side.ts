// SPDX-License-Identifier: AGPL-3.0-or-later

/** Where traffic keeps left. All names are those that countryAt() gives; some are not the same in each browser. */
const LEFT = new Set([
  "United Kingdom", "Ireland", "Isle of Man", "Jersey", "Guernsey", "Malta", "Cyprus",
  "Australia", "New Zealand", "Fiji", "Samoa", "Tonga", "Papua New Guinea", "Solomon Islands", "Kiribati", "Nauru", "Tuvalu", "Cook Islands", "Niue",
  "Japan", "India", "Pakistan", "Bangladesh", "Nepal", "Bhutan", "Sri Lanka", "Maldives", "Thailand", "Malaysia", "Singapore", "Indonesia", "Brunei", "Timor-Leste", "Hong Kong", "Hong Kong SAR China", "Macao", "Macao SAR China",
  "South Africa", "Lesotho", "Eswatini", "Namibia", "Botswana", "Zimbabwe", "Zambia", "Malawi", "Mozambique", "Tanzania", "Kenya", "Uganda", "Mauritius", "Seychelles", "St. Helena", "St. Helena, Ascension & Tristan da Cunha",
  "Jamaica", "Barbados", "Bahamas", "Trinidad & Tobago", "St. Lucia", "Grenada", "Dominica", "Antigua & Barbuda", "St. Kitts & Nevis", "St. Vincent & Grenadines", "Cayman Islands", "Bermuda", "Guyana", "Suriname", "Falkland Islands", "U.S. Virgin Islands", "British Virgin Islands", "Turks & Caicos Islands", "Anguilla", "Montserrat",
]);

export const keepsLeft = (country: string | undefined): boolean => LEFT.has(country ?? "");
