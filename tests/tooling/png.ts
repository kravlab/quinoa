// Reads the pixels of a PNG, so that a test can look at a committed image
// without an image library or a browser.
import { inflateSync } from "node:zlib";

/** The red, green, blue and alpha of one pixel, each 0 to 255. */
export type Pixel = [number, number, number, number];

/** A decoded image. */
export interface Png {
  width: number;
  height: number;
  pixel: (x: number, y: number) => Pixel;
}

/** The byte a filtered one is relative to: the Paeth predictor of the format. */
function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const [a, b, c] = [left, up, upLeft].map((v) => Math.abs(estimate - v));
  if (a! <= b! && a! <= c!) return left;
  return b! <= c! ? up : upLeft;
}

/**
 * Decodes an image of 8 bits a channel, with or without alpha and not
 * interlaced, which is what a browser writes; throws on any other.
 */
export function decodePng(file: Buffer): Png {
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  const [depth, colorType, , , interlace] = file.subarray(24, 29);
  const channels = colorType === 2 ? 3 : colorType === 6 ? 4 : 0;
  if (depth !== 8 || channels === 0 || interlace !== 0) {
    throw new Error("Unsupported PNG: expected 8-bit RGB or RGBA");
  }

  const data: Buffer[] = [];
  // Each chunk is its length, its type, its bytes and a checksum.
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    if (file.toString("latin1", at + 4, at + 8) === "IDAT") {
      data.push(file.subarray(at + 8, at + 8 + length));
    }
    at += length + 12;
  }

  const filtered = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const bytes = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = filtered[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const at = y * stride + x;
      const left = x >= channels ? bytes[at - channels]! : 0;
      const up = y > 0 ? bytes[at - stride]! : 0;
      const upLeft =
        x >= channels && y > 0 ? bytes[at - stride - channels]! : 0;
      const predicted = [
        0,
        left,
        up,
        (left + up) >> 1,
        paeth(left, up, upLeft),
      ][filter!]!;
      // A Buffer keeps the low byte, which is the sum modulo 256.
      bytes[at] = filtered[y * (stride + 1) + 1 + x]! + predicted;
    }
  }

  return {
    width,
    height,
    pixel: (x, y) => {
      const at = y * stride + x * channels;
      const alpha = channels === 4 ? bytes[at + 3]! : 255;
      return [bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, alpha];
    },
  };
}
