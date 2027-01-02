// SPDX-License-Identifier: AGPL-3.0-or-later
import { CITY_FRONTS } from "./made-of.ts";

/**
 * The fronts of streets in a city: shops on the ground floor, and above them the windows that belong to the place.
 * `cityFront` returns false where there is only wall. Needs the functions of roadside.ts.
 */
export const CITY_GLSL = /* glsl */ `
bool cityFront(float front, float house, vec2 cell, vec2 p, vec3 plain, inout vec3 color, inout float relief, inout vec3 lamp) {
  float side = abs(p.x);
  float near = clamp(1.4 - 9.0 * max(fwidth(p.x), fwidth(p.y)), 0.0, 1.0);
  float seen = shown(vec2(0.13, 100.0));
  float some = chance(cell + 31.0), choice = chance(vec2(house, 7.0)), habit = chance(vec2(house, 9.0));
  bool isGlass = front > 3.5;
  bool isShop = cell.y < 0.5 && chance(vec2(house, 3.0)) < (isGlass ? 1.0 : 0.8);
  // What is found here: 0 is the wall, 1 something solid, and 2 glass.
  float what = 0.0;
  vec3 solid = plain;
  float out_ = 0.0, shine = 1.2, rail = 0.0, goods = 0.0, curtain = 0.0, shade = 0.0;
  if (isShop) {
    // A wide window in a frame, and a board above it.
    vec3 paint = choice < 0.2 ? vec3(0.03, 0.09, 0.07) : choice < 0.4 ? vec3(0.22, 0.025, 0.03) : choice < 0.6 ? vec3(0.03, 0.05, 0.11) : choice < 0.8 ? vec3(0.05, 0.05, 0.05) : vec3(0.3, 0.2, 0.09);
    bool isDoor = chance(cell + 5.0) < 0.3;
    bool isBoard = p.y > 2.08;
    bool isFrame = side > 1.28 || p.y < (isDoor ? 0.06 : 0.4) || p.y > 2.02 || (isDoor && abs(side - 0.5) < 0.04);
    what = side > 1.36 || p.y > 2.62 || p.y < 0.0 ? 0.0 : isBoard || isFrame ? 1.0 : 2.0;
    solid = paint * (isBoard ? (p.y > 2.56 || p.y < 2.14 ? 1.6 : 1.0) : 1.25);
    out_ = what > 1.5 ? -0.04 : isBoard ? 0.05 : 0.0;
    shine = 1.5;
    goods = 0.45 * step(p.y, 0.9 + 0.5 * chance(vec2(floor(p.x * 3.0), cell.x)));
  } else if (isGlass) {
    bool isEdge = abs(fract(p.x / 1.5 + 0.5) - 0.5) < 0.03 || p.y < 0.1;
    what = isEdge || p.y < 0.75 ? 1.0 : 2.0;
    solid = mix(mix(plain, vec3(0.16, 0.2, 0.23), 0.6), vec3(0.5, 0.52, 0.53), isEdge ? 0.7 * near + 0.1 : 0.0);
    shine = 0.9;
  } else if (front > 2.5) {
    // Wide and white, without shutters.
    bool isFrame = side > 0.92 || p.y < 0.76 || p.y > 2.34 || side < 0.035 || abs(p.y - 1.85) < 0.03;
    what = side > 1.02 || p.y < 0.66 || p.y > 2.42 ? 0.0 : isFrame ? 1.0 : 2.0;
    solid = vec3(0.8, 0.79, 0.75);
    out_ = isFrame ? 0.02 : -0.05;
  } else if (front > 0.5) {
    // Doors of glass, behind a rail of iron.
    bool isParis = front > 1.5;
    float wide = isParis && (cell.y == 2.0 || cell.y == 5.0) ? 1.51 : 0.78;
    bool isFloor = side < wide && p.y < 0.1; // of a balcony
    bool isOpening = side < 0.56 && p.y < 2.36;
    bool isFrame = side > 0.47 || p.y > 2.28 || side < 0.035 || abs(p.y - 1.72) < 0.025 || p.y < 0.45;
    bool isStone = side < 0.74 && p.y < 2.56; // around it, and as a line between two floors
    float ring = length(vec2(fract(p.x / 0.52) - 0.5, (p.y - 0.5) / 0.52));
    rail = side < wide && p.y < 1.0 && !isFloor ? max(step(0.93, p.y), mix(0.34, step(abs(fract(p.x / 0.13) - 0.5), 0.13), seen)) : 0.0;
    rail = max(rail, isParis && rail > 0.0 && seen > 0.3 ? step(ring, 0.34) * step(0.26, ring) : 0.0);
    what = isFloor ? 1.0 : isOpening ? (isFrame ? 1.0 : 2.0) : isStone || p.y > 2.66 || rail > 0.0 ? 1.0 : 0.0;
    solid = isFloor ? plain * (p.y > 0.03 ? 1.08 : 0.5) : isOpening ? (isParis ? vec3(0.72, 0.7, 0.64) : habit < 0.5 ? vec3(0.2, 0.1, 0.05) : vec3(0.62, 0.6, 0.54)) : isStone ? plain * 1.1 : p.y > 2.66 ? plain * 1.08 : color;
    out_ = isFloor ? 0.09 : isOpening ? (isFrame ? 0.0 : -0.06) : isStone ? 0.035 : p.y > 2.66 ? 0.03 : 0.0;
    shade = isOpening && !isFloor ? 0.45 * smoothstep(2.0, 2.36, p.y) : 0.0;
    curtain = some > 0.45 ? 0.55 * smoothstep(0.2, 0.26, side + 0.05 * p.y) : 0.0;
  }
  // Behind glass: a dark room with the sky in it, and lamps in the evening.
  float isPane = step(1.5, what);
  float turn = 0.05 + 1.55 * chance(cell + 77.0);
  vec3 room = mix(vec3(0.02, 0.03, 0.04), vec3(0.13, 0.18, 0.23), clamp(0.25 + 0.3 * (isShop ? p.y : p.y - 1.5) + 0.35 * spots(vec2(p.x * 1.3 + some * 40.0, p.y * 0.8)), 0.0, 0.8));
  room += isGlass && !isShop ? vec3(0.02, 0.04, 0.055) : vec3(0.0);
  room = mix(room, vec3(0.3, 0.24, 0.17) * (0.6 + chance(floor(p * vec2(3.0, 2.2)) + cell)), goods);
  room = mix(room, vec3(0.42, 0.4, 0.36), curtain);
  float isHere = step(0.5, what);
  vec3 iron = vec3(0.025, 0.028, 0.03);
  color = mix(color, mix(mix(solid, room, isPane) * (1.0 - shade), iron, rail), isHere);
  relief = mix(relief, near * out_, isHere);
  glass = mix(glass, isPane * (1.0 - rail), isHere);
  lamp = mix(lamp, mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.78, 0.46), some) * smoothstep(turn, turn + 0.05, lit) * shine * (1.0 - rail), isPane);
  return what > 0.5;
}
`;
export const CITY_FROM = CITY_FRONTS.usual;
