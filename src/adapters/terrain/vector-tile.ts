// SPDX-License-Identifier: AGPL-3.0-or-later

// Reads "vector tiles": squares of a map with shapes instead of a picture.
// See https://github.com/mapbox/vector-tile-spec. Only what this game needs of them.

export interface Shape {
  /** Whether it is an outline, and not points or lines. */
  isArea: boolean;
  tags: Record<string, string | number | boolean>;
  /** Points, lines or outlines. In parts of the square, from its north-west corner: 0 to 1, or a little outside. */
  parts: { x: number; y: number }[][];
}

/** The shapes in the layers with these names. */
export function readShapes(file: Uint8Array, wanted: readonly string[]): Map<string, Shape[]> {
  const found = new Map<string, Shape[]>();
  for (const layer of fields(file)) {
    if (layer.number !== 3) continue;
    const parts = [...fields(layer.bytes)];
    const of = (number: number) => parts.filter((part) => part.number === number);
    const name = text(of(1)[0]!.bytes);
    if (!wanted.includes(name)) continue;
    const size = of(5)[0]?.value ?? 4096;
    const keys = of(3).map(({ bytes }) => text(bytes));
    const values = of(4).map(({ bytes }) => readValue(bytes));
    found.set(name, of(2).map(({ bytes }) => {
      const shape: Shape = { isArea: false, tags: {}, parts: [] };
      for (const { number, value, bytes: content } of fields(bytes)) {
        if (number === 3) shape.isArea = value === 3;
        else if (number === 2) {
          const pairs = numbers(content);
          for (let i = 0; i + 1 < pairs.length; i += 2) shape.tags[keys[pairs[i]!]!] = values[pairs[i + 1]!]!;
        } else if (number === 4) shape.parts = readParts(numbers(content), size);
      }
      return shape;
    }));
  }
  return found;
}

function readParts(commands: number[], size: number): Shape["parts"] {
  const parts: Shape["parts"] = [];
  let [x, y, i] = [0, 0, 0];
  const step = () => {
    const value = commands[i++]!;
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  while (i < commands.length) {
    const command = commands[i++]!;
    const [kind, count] = [command & 7, command >> 3];
    if (kind === 7) continue; // the outline is closed
    for (let n = 0; n < count; n++) {
      x += step();
      y += step();
      if (kind === 1) parts.push([]);
      parts.at(-1)!.push({ x: x / size, y: y / size });
    }
  }
  return parts;
}

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function readValue(bytes: Uint8Array): string | number | boolean {
  for (const { number, value, bytes: content } of fields(bytes)) {
    const view = new DataView(content.buffer, content.byteOffset, content.byteLength);
    if (number === 1) return text(content);
    if (number === 2) return view.getFloat32(0, true);
    if (number === 3) return view.getFloat64(0, true);
    if (number === 6) return value % 2 ? -(value + 1) / 2 : value / 2;
    return number === 7 ? value === 1 : value;
  }
  return "";
}

/** A whole number is written in groups of 7 bits, the lowest first. */
function readNumber(bytes: Uint8Array, at: number): [value: number, next: number] {
  let [value, scale] = [0, 1];
  for (;;) {
    const byte = bytes[at++];
    if (byte === undefined) throw new Error("This piece of the map is not complete");
    value += (byte & 127) * scale;
    if (byte < 128) return [value, at];
    scale *= 128;
  }
}

function numbers(bytes: Uint8Array): number[] {
  const found: number[] = [];
  for (let at = 0; at < bytes.length;) {
    const [value, next] = readNumber(bytes, at);
    found.push(value);
    at = next;
  }
  return found;
}

function* fields(bytes: Uint8Array): Generator<{ number: number; value: number; bytes: Uint8Array }> {
  for (let at = 0; at < bytes.length;) {
    const [key, start] = readNumber(bytes, at);
    const kind = key & 7;
    let [value, from, length] = [0, start, kind === 1 ? 8 : kind === 5 ? 4 : 0];
    if (kind === 0) [value, from] = readNumber(bytes, start);
    else if (kind === 2) [length, from] = readNumber(bytes, start);
    at = from + length;
    yield { number: Math.floor(key / 8), value, bytes: bytes.subarray(from, at) };
  }
}
