// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, Vector3 } from "three";
import type { Sun } from "../core/ride/day.ts";

/** Everything that the time of day changes. The colours are of the light, or of the sky. */
export interface Daylight {
  /** From the ground towards the sun, also when it is below the horizon, and towards the moon. */
  sun: Vector3;
  moon: Vector3;
  /** Where the light that casts shadows comes from: the sun, or at night the moon. */
  from: Vector3;
  light: Color;
  lightPower: number;
  /** The light from everywhere: from above, and from the ground. */
  above: Color;
  below: Color;
  aroundPower: number;
  /** The sky from the horizon to right above. Land far away fades into `haze`. */
  haze: Color;
  middle: Color;
  high: Color;
  /** Around the sun, and how much of it. */
  glow: Color;
  glowPower: number;
  /** From 0 to 1: how well stars and moon can be seen. */
  night: number;
  /** From 0 to 1: lamps on bikes and in houses go on at dusk. */
  lamps: number;
  /** From 0 to 1: how much of the sky is grey. */
  clouds: number;
}

/** For heights of the sun in degrees, from low to high. In between, everything is mixed. */
const LOOKS = [
  { up: -11, light: 0x9fbcff, lightPower: 1.7, above: 0x6f8fd0, below: 0x2d3550, aroundPower: 1.05, haze: 0x1d2b4a, middle: 0x121d3b, high: 0x070c1f, glow: 0x2a3a66, glowPower: 0, night: 1 },
  { up: -6, light: 0x9fbcff, lightPower: 0.8, above: 0x7d92cc, below: 0x3c3f58, aroundPower: 1.35, haze: 0x3a4468, middle: 0x263660, high: 0x101a3c, glow: 0xb8587a, glowPower: 0.35, night: 0.75 },
  { up: -3, light: 0xff9a70, lightPower: 0, above: 0x9a9fd0, below: 0x5a4f5e, aroundPower: 1.8, haze: 0x7d6c86, middle: 0x4d5c94, high: 0x1f3163, glow: 0xff7a55, glowPower: 0.7, night: 0.2 },
  { up: 1, light: 0xff9458, lightPower: 1.7, above: 0xb4b4dc, below: 0x7a6858, aroundPower: 1.8, haze: 0xd6a08c, middle: 0x9c93b8, high: 0x3d62a0, glow: 0xff9a4e, glowPower: 0.95, night: 0 },
  { up: 6, light: 0xffb878, lightPower: 2.6, above: 0xc0c6e4, below: 0x8a7658, aroundPower: 1.55, haze: 0xe4c4a8, middle: 0xa9b7d2, high: 0x4478b8, glow: 0xffc27a, glowPower: 0.95, night: 0 },
  { up: 16, light: 0xffdcae, lightPower: 2.9, above: 0xc4d6f0, below: 0x8f8a5c, aroundPower: 1.5, haze: 0xdcdedb, middle: 0x9bc0e0, high: 0x3f80c8, glow: 0xffe6bc, glowPower: 0.9, night: 0 },
  { up: 32, light: 0xffe9c9, lightPower: 3, above: 0xc4dcf5, below: 0x8f8a5c, aroundPower: 1.5, haze: 0xd3e2ea, middle: 0x93c3e8, high: 0x3f86cf, glow: 0xfff1d2, glowPower: 0.85, night: 0 },
].map(({ up, lightPower, aroundPower, glowPower, night, ...colors }) => ({
  up, numbers: { lightPower, aroundPower, glowPower, night },
  colors: Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, new Color(color)])) as Record<keyof typeof colors, Color>,
}));
/** The colour of the air far away on a clear day. */
export const DAY_HAZE = LOOKS.at(-1)!.colors.haze;

const SUN_TO_MOON_UP = -3; // the sun is this high when the moon takes over. Neither gives light then
const LAMPS_UP = [5, -3] as const; // the sun, when the first and the last go on
const LOWEST_LIGHT = 5; // degrees; lower, shadows would reach further than they are drawn
const MOON_BESIDE = 150; // degrees from the sun, so that it is not right opposite

const direction = (upDegrees: number, towardsDegrees: number): Vector3 => {
  const [up, towards] = [(upDegrees * Math.PI) / 180, (towardsDegrees * Math.PI) / 180];
  // x is east, y is up and z is south.
  return new Vector3(Math.sin(towards) * Math.cos(up), Math.sin(up), -Math.cos(towards) * Math.cos(up));
};

export function daylightAt({ up, towards }: Sun): Daylight {
  const next = LOOKS.findIndex((look) => look.up > up);
  const [a, b] = next < 0 ? [LOOKS.at(-1)!, LOOKS.at(-1)!] : [LOOKS[Math.max(0, next - 1)]!, LOOKS[next]!];
  const part = a === b ? 0 : (up - a.up) / (b.up - a.up);
  const color = (name: keyof typeof a.colors) => a.colors[name].clone().lerp(b.colors[name], part);
  const number = (name: keyof typeof a.numbers) => a.numbers[name] + (b.numbers[name] - a.numbers[name]) * part;
  const moonUp = 5 - 1.2 * up; // it climbs while the sun goes further down, but stays in view
  const isMoon = up < SUN_TO_MOON_UP;
  const moon = direction(Math.max(-20, moonUp), towards + MOON_BESIDE);
  return {
    sun: direction(up, towards), moon,
    from: isMoon ? moon : direction(Math.max(LOWEST_LIGHT, up), towards),
    light: color("light"), lightPower: number("lightPower"),
    above: color("above"), below: color("below"), aroundPower: number("aroundPower"),
    haze: color("haze"), middle: color("middle"), high: color("high"), glow: color("glow"), glowPower: number("glowPower"), night: number("night"),
    lamps: Math.min(1, Math.max(0, (LAMPS_UP[0] - up) / (LAMPS_UP[0] - LAMPS_UP[1]))),
    clouds: 0,
  };
}

/** The same time of day below grey clouds: less sun, softer light, and no stars. */
export function overcast(light: Daylight, clouds: number): Daylight {
  if (clouds <= 0) return light;
  const mixed = (color: Color, tint: number, part: number) => {
    const grey = 0.3 * light.haze.r + 0.55 * light.haze.g + 0.15 * light.haze.b;
    return color.clone().lerp(new Color(0.93, 0.98, 1.06).multiplyScalar(grey).lerp(light.haze, 0.35 + 0.4 * light.night).multiplyScalar(tint), part * clouds);
  };
  return {
    ...light, clouds,
    lightPower: light.lightPower * (1 - 0.82 * clouds), aroundPower: light.aroundPower * (1 + 0.12 * clouds), glowPower: light.glowPower * (1 - 0.92 * clouds),
    haze: mixed(light.haze, 0.78, 0.9), middle: mixed(light.middle, 0.66, 0.9), high: mixed(light.high, 0.5, 0.92),
    night: light.night * (1 - clouds), lamps: Math.max(light.lamps, 0.2 * clouds), // it is dark enough for the first lamps
  };
}
