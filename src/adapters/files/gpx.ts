// SPDX-License-Identifier: AGPL-3.0-or-later
import { RouteProblem, type TrackPoint } from "../../core/route/track.ts";

export const LARGEST_FILE_BYTES = 60_000_000;

/**
 * Reads the line of a GPX file: only places, heights and the name. Times, heart rate, power and
 * everything else in the file are never looked at (SPEC.md 1.3).
 */
export function readGpx(text: string): { name: string | undefined; points: TrackPoint[] } {
  if (!/<(\w+:)?gpx[\s>]/.test(text)) {
    throw new RouteProblem("This is not a GPX file. In Garmin Connect or Strava, open the ride and choose Export GPX.");
  }
  // A ride has track points. A planned route may only have route points.
  let points = readPoints(text, "trkpt");
  if (points.length === 0) points = readPoints(text, "rtept");
  const inTrack = text.search(/<(\w+:)?(trk|rte)[\s>]/);
  const name = inTrack < 0 ? undefined : /<(?:\w+:)?name>([^<]*|<!\[CDATA\[.*?\]\]>)<\//.exec(text.slice(inTrack, inTrack + 5000))?.[1];
  return { name: name && (plain(name) || undefined), points };
}

function readPoints(text: string, tag: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  const pieces = text.split(new RegExp(`<(?:\\w+:)?${tag}\\s`));
  for (const piece of pieces.slice(1)) {
    const start = piece.slice(0, piece.indexOf(">"));
    const attribute = (key: string) => Number.parseFloat(new RegExp(`\\b${key}\\s*=\\s*["']([^"']*)`).exec(start)?.[1] ?? "");
    const [latitude, longitude] = [attribute("lat"), attribute("lon")];
    if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) continue;
    const heightM = start.endsWith("/") ? NaN : Number.parseFloat(/<(?:\w+:)?ele>\s*([^<]*)/.exec(piece)?.[1] ?? "");
    points.push({ latitude, longitude, ...(Number.isFinite(heightM) && { heightM }) });
  }
  return points;
}

const SIGNS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** Text from a file as the rider should see it. */
export const plain = (text: string) => text.replace(/^<!\[CDATA\[|\]\]>$/g, "").replace(/&#(\d{1,6});/g, (_, code: string) => String.fromCodePoint(Number(code))).replace(/&(amp|lt|gt|quot|apos);/g, (_, sign: string) => SIGNS[sign]!).trim();
