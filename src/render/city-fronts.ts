// SPDX-License-Identifier: AGPL-3.0-or-later
import { CITY_FRONTS } from "./made-of.ts";

/**
 * The fronts of streets in a city: shops on the ground floor, and above them the windows that belong to the place.
 * `cityFront` returns false where there is only wall. Needs the functions of roadside.ts.
 */
export const CITY_GLSL = /* glsl */ `
// What is behind glass: a dark room with the sky in it, and lamps in the evening.
vec3 pane(vec2 p, vec2 cell, float shine, inout vec3 lamp) {
  float some = chance(cell + 31.0);
  vec3 room = mix(vec3(0.02, 0.03, 0.04), vec3(0.13, 0.18, 0.23), clamp(0.25 + 0.3 * p.y + 0.35 * spots(vec2(p.x * 1.3 + some * 40.0, p.y * 0.8)), 0.0, 0.8));
  float turn = 0.05 + 1.55 * chance(cell + 77.0);
  lamp = mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.78, 0.46), some) * smoothstep(turn, turn + 0.05, lit) * shine;
  glass = 1.0;
  return room;
}

bool cityFront(float front, float house, vec2 cell, vec2 p, vec3 plain, inout vec3 color, inout float relief, inout vec3 lamp) {
  float side = abs(p.x);
  float near = clamp(1.4 - 9.0 * max(fwidth(p.x), fwidth(p.y)), 0.0, 1.0);
  vec3 iron = vec3(0.025, 0.028, 0.03);
  bool isGlass = front > 3.5;
  if (cell.y < 0.5 && chance(vec2(house, 3.0)) < (isGlass ? 1.0 : 0.8)) {
    // A shop: a wide window in a frame, and a board above it.
    float choice = chance(vec2(house, 7.0));
    vec3 paint = choice < 0.2 ? vec3(0.03, 0.09, 0.07) : choice < 0.4 ? vec3(0.22, 0.025, 0.03) : choice < 0.6 ? vec3(0.03, 0.05, 0.11) : choice < 0.8 ? vec3(0.05, 0.05, 0.05) : vec3(0.3, 0.2, 0.09);
    if (side > 1.36 || p.y > 2.62 || p.y < 0.0) return false;
    if (p.y > 2.08) {
      relief = near * 0.05;
      color = paint * (p.y > 2.56 || p.y < 2.14 ? 1.6 : 1.0);
      return true;
    }
    bool isDoor = chance(cell + 5.0) < 0.3;
    if (side > 1.28 || p.y < (isDoor ? 0.06 : 0.4) || p.y > 2.02 || (isDoor && abs(side - 0.5) < 0.04)) {
      color = paint * 1.25;
      return true;
    }
    relief = -near * 0.04;
    color = pane(p, cell, 1.5, lamp);
    // Things in the window.
    color = mix(color, vec3(0.3, 0.24, 0.17) * (0.6 + chance(floor(p * vec2(3.0, 2.2)) + cell)), 0.45 * step(p.y, 0.9 + 0.5 * chance(vec2(floor(p.x * 3.0), cell.x))));
    return true;
  }
  if (isGlass) {
    bool isEdge = abs(fract(p.x / 1.5 + 0.5) - 0.5) < 0.03 || p.y < 0.1;
    color = p.y < 0.75 ? mix(plain, vec3(0.16, 0.2, 0.23), 0.6) : pane(vec2(p.x, p.y - 1.5), cell, 0.9, lamp) + vec3(0.02, 0.04, 0.055);
    if (isEdge) { color = mix(color, vec3(0.5, 0.52, 0.53), 0.7 * near + 0.1); glass = 0.0; }
    return true;
  }
  if (front > 2.5) {
    // Wide and white, without shutters.
    if (side > 1.02 || p.y < 0.66 || p.y > 2.42) return false;
    if (side > 0.92 || p.y < 0.76 || p.y > 2.34 || side < 0.035 || (abs(p.y - 1.85) < 0.03)) {
      relief = near * 0.02;
      color = vec3(0.8, 0.79, 0.75);
      return true;
    }
    relief = -near * 0.05;
    color = pane(vec2(p.x, p.y - 1.5), cell, 1.2, lamp);
    return true;
  }
  if (front < 0.5) return false;
  // Doors of glass, behind a rail of iron.
  bool isParis = front > 1.5;
  float wide = isParis && (cell.y == 2.0 || cell.y == 5.0) ? 1.51 : 0.78;
  if (side < wide && p.y < 0.1) {
    relief = near * 0.09; // the floor of a balcony
    color = plain * (p.y > 0.03 ? 1.08 : 0.5);
    return true;
  }
  float seen = shown(vec2(0.13, 100.0));
  float rail = side < wide && p.y < 1.0 ? max(step(0.93, p.y), mix(0.34, step(abs(fract(p.x / 0.13) - 0.5), 0.13), seen)) : 0.0;
  if (isParis && rail > 0.0 && seen > 0.3) rail = max(rail, step(length(vec2(fract(p.x / 0.52) - 0.5, (p.y - 0.5) / 0.52)) , 0.34) * step(0.26, length(vec2(fract(p.x / 0.52) - 0.5, (p.y - 0.5) / 0.52))));
  bool isOpening = side < 0.56 && p.y < 2.36;
  if (isOpening) {
    bool isFrame = side > 0.47 || p.y > 2.28 || side < 0.035 || abs(p.y - 1.72) < 0.025 || p.y < 0.45;
    if (isFrame) color = (isParis ? vec3(0.72, 0.7, 0.64) : chance(vec2(house, 9.0)) < 0.5 ? vec3(0.2, 0.1, 0.05) : vec3(0.62, 0.6, 0.54));
    else {
      relief = -near * 0.06;
      color = pane(vec2(p.x, p.y - 1.5), cell, 1.2, lamp);
      float curtain = chance(cell + 31.0) > 0.45 ? smoothstep(0.2, 0.26, side + 0.05 * p.y) : 0.0;
      color = mix(color, vec3(0.42, 0.4, 0.36), 0.55 * curtain);
    }
    color *= 1.0 - 0.45 * smoothstep(2.0, 2.36, p.y);
  } else if (side < 0.74 && p.y < 2.56) {
    relief = near * 0.035; // stone around it
    color = plain * 1.1;
  } else if (rail <= 0.0) {
    if (p.y < 2.66) return false;
    relief = near * 0.03; // a line of stone between two floors
    color = plain * 1.08;
  }
  if (rail > 0.0) {
    color = mix(color, iron, rail);
    lamp *= 1.0 - rail;
    glass *= 1.0 - rail;
  }
  return true;
}
`;
export const CITY_FROM = CITY_FRONTS.usual;
