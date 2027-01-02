// SPDX-License-Identifier: AGPL-3.0-or-later

/** Where to write distances along a route: round numbers, at most about six, and always the end. */
export function distanceMarks(lengthM: number): { at: number; text: string }[] {
  const lengthKm = lengthM / 1000;
  const stepKm = [0.5, 1, 2, 5, 10, 20, 50, 100].find((step) => lengthKm / step <= 6) ?? 200;
  const marks = [];
  // The last round number is left out if it would touch the end.
  for (let i = 0; i * stepKm < lengthKm - 0.4 * stepKm; i++) marks.push({ at: (i * stepKm) / lengthKm, text: String(i * stepKm) });
  return [...marks, { at: 1, text: `${lengthKm.toFixed(1)} km` }];
}
