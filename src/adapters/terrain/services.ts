// SPDX-License-Identifier: AGPL-3.0-or-later

/** The only places on the internet that the game asks for anything, besides its own. vite.config.ts tells the browser to refuse all others. */
export const SERVICES = {
  heights: "https://elevation-tiles-prod.s3.amazonaws.com",
  cover: "https://planetarycomputer.microsoft.com",
  streets: "https://tiles.openfreemap.org",
} as const;
