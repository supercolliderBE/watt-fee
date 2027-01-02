// SPDX-License-Identifier: AGPL-3.0-or-later
// Makes the files of maps smaller, by leaving out what the game does not use.
import { crc32, deflateSync, inflateSync } from "node:zlib";

const SIZE = 256; // each way in a picture
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const [RGB, PALETTE, RGBA] = [2, 3, 6];
const STREET_LAYERS = ["building", "poi", "transportation", "waterway", "place", "mountain_peak", "landcover", "landuse"];

const nearest = (left: number, up: number, corner: number) => {
  const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
};
const GUESSES = [() => 0, (left: number) => left, (_: number, up: number) => up, (left: number, up: number) => (left + up) >> 1, nearest];

/** The pixels of a PNG picture with 8 bits for each colour, and how many colours it has. */
export function readPng(file: Buffer): { pixels: Uint8Array; channels: number } {
  const parts: Buffer[] = [];
  let channels = 0;
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    const kind = file.toString("latin1", at + 4, at + 8);
    if (kind === "IHDR") {
      channels = file[at + 17] === RGB ? 3 : file[at + 17] === RGBA ? 4 : 0;
      if (file.readUInt32BE(at + 8) !== SIZE || file.readUInt32BE(at + 12) !== SIZE || file[at + 16] !== 8 || !channels || file[at + 20] !== 0) throw new Error("Another kind of picture");
    }
    if (kind === "IDAT") parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  }
  const data = inflateSync(Buffer.concat(parts));
  const line = SIZE * channels;
  const pixels = new Uint8Array(SIZE * line);
  for (let y = 0; y < SIZE; y++) {
    const guess = GUESSES[data[y * (line + 1)]!]!;
    for (let i = 0; i < line; i++) {
      const at = y * line + i;
      const [left, up] = [i < channels ? 0 : pixels[at - channels]!, y === 0 ? 0 : pixels[at - line]!];
      pixels[at] = data[y * (line + 1) + 1 + i]! + guess(left, up, i < channels || y === 0 ? 0 : pixels[at - line - channels]!);
    }
  }
  return { pixels, channels };
}

export function writePng(colorType: number, rows: Buffer, extra: [string, Buffer][] = []): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIZE, 0);
  head.writeUInt32BE(SIZE, 4);
  head.set([8, colorType], 8);
  const part = ([kind, content]: [string, Buffer]) => {
    const all = Buffer.concat([Buffer.alloc(4), Buffer.from(kind, "latin1"), content, Buffer.alloc(4)]);
    all.writeUInt32BE(content.length, 0);
    all.writeUInt32BE(crc32(all.subarray(4, -4)), all.length - 4);
    return all;
  };
  return Buffer.concat([SIGNATURE, ...([["IHDR", head], ...extra, ["IDAT", deflateSync(rows, { level: 9, memLevel: 9 })], ["IEND", Buffer.alloc(0)]] as [string, Buffer][]).map(part)]);
}

/** Heights in steps of 25 cm instead of 4 mm, or 1 m for mountains far away. The map itself is not better than a few metres. */
export function shrinkHeights(file: Buffer, isFar: boolean): Buffer {
  const { pixels, channels } = readPng(file);
  const line = SIZE * 3;
  const all = new Uint8Array(SIZE * line);
  for (let i = 0; i < SIZE * SIZE; i++) {
    all[i * 3] = pixels[i * channels]!;
    all[i * 3 + 1] = pixels[i * channels + 1]!;
    all[i * 3 + 2] = pixels[i * channels + 2]! & (isFar ? 0 : 0xc0);
  }
  const rows = Buffer.alloc(SIZE * (line + 1));
  for (let y = 0; y < SIZE; y++) {
    let least = Infinity;
    GUESSES.forEach((guess, which) => {
      const row = new Uint8Array(line);
      let sum = 0;
      for (let i = 0; i < line; i++) {
        const at = y * line + i;
        row[i] = all[at]! - guess(i < 3 ? 0 : all[at - 3]!, y === 0 ? 0 : all[at - line]!, i < 3 || y === 0 ? 0 : all[at - line - 3]!);
        sum += row[i]! < 128 ? row[i]! : 256 - row[i]!;
      }
      if (sum >= least) return;
      least = sum;
      rows[y * (line + 1)] = which;
      rows.set(row, y * (line + 1) + 1);
    });
  }
  return writePng(RGB, rows);
}

/** The same picture, with a number for each of its few colours. */
export function shrinkCovers(file: Buffer): Buffer {
  const { pixels, channels } = readPng(file);
  const colors = new Map<number, number>();
  const rows = Buffer.alloc(SIZE * (SIZE + 1));
  for (let i = 0; i < SIZE * SIZE; i++) {
    const alpha = channels === 4 ? pixels[i * channels + 3]! : 255;
    const color = ((pixels[i * channels]! << 24) | (pixels[i * channels + 1]! << 16) | (pixels[i * channels + 2]! << 8) | alpha) >>> 0;
    if (!colors.has(color)) colors.set(color, colors.size);
    rows[Math.floor(i / SIZE) * (SIZE + 1) + 1 + (i % SIZE)] = colors.get(color)!;
  }
  if (colors.size > 256) return file;
  const all = [...colors.keys()];
  return writePng(PALETTE, rows, [["PLTE", Buffer.from(all.flatMap((color) => [color >>> 24, (color >>> 16) & 255, (color >>> 8) & 255]))], ["tRNS", Buffer.from(all.map((color) => color & 255))]]);
}

/** Only the layers that the game reads. The file is a list of layers, each with its length and its name. */
export function shrinkStreets(file: Buffer): Buffer {
  const kept: Buffer[] = [];
  for (let at = 0; at < file.length; ) {
    const start = at;
    const number = () => {
      let value = 0;
      for (let shift = 0; ; shift += 7) {
        const byte = file[at++]!;
        value += (byte & 127) * 2 ** shift;
        if (byte < 128) return value;
      }
    };
    if (number() !== 26) throw new Error("Another kind of map");
    const length = number();
    const end = at + length;
    let name = "";
    while (at < end && !name) {
      const key = number();
      if (key % 8 === 2) {
        const size = number();
        if (key === 10) name = file.toString("utf8", at, at + size);
        at += size;
      } else if (key % 8 === 0) number();
      else throw new Error("Another kind of map");
    }
    at = end;
    if (STREET_LAYERS.includes(name)) kept.push(file.subarray(start, end));
  }
  return Buffer.concat(kept);
}

/** Makes one file smaller, whichever map it is from. */
export function shrinkMap(url: string, file: Buffer): Buffer {
  if (file.length === 0) return file; // the service has no map of this place
  if (url.includes("/terrarium/")) return shrinkHeights(file, url.includes("/terrarium/10/"));
  return url.includes(".pbf") ? shrinkStreets(file) : shrinkCovers(file);
}
