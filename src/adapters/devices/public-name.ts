// SPDX-License-Identifier: AGPL-3.0-or-later

/** Leaves out the unit number that many devices put at the end, such as "Tacx Neo 2T 12345". */
export const publicName = (name: string): string =>
  name.replace(/[\s:#-]*(\d{3,}|(?=[0-9A-F]*\d)[0-9A-F]{4,})$/i, "");
