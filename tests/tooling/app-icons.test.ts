// The committed PNG icons of the app (BUILD-17). They are read as files only, so
// that the suite starts no browser.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { iconPage } from "../../scripts/app-icon-files.ts";
import { root } from "./fixture-tree.ts";
import { decodePng, type Pixel, type Png } from "./png.ts";

/** Where the generator puts the icons that are committed. */
const directory = join(root, "public/icons");

/** Each icon and its edge in pixels, as the specification asks for them. */
const ICONS: [string, number][] = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-maskable-512.png", 512],
];

/** Decodes one committed icon. */
function read(file: string): Png {
  return decodePng(readFileSync(join(directory, file)));
}

/** Every pixel of an image with its place. */
function pixelsOf({ width, height, pixel }: Png) {
  return Array.from({ length: width * height }, (_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return { x, y, color: pixel(x, y) };
  });
}

/** An opaque colour as `#rrggbb`. */
function hex([red, green, blue]: Pixel): string {
  return `#${Buffer.from([red, green, blue]).toString("hex")}`;
}

describe("app icons of the repository", () => {
  it("are exactly the three files of the manifest", () => {
    expect(readdirSync(directory).sort()).toEqual(ICONS.map(([file]) => file));
  });

  it.each(ICONS)("%s is a square of %i px", (file, size) => {
    const { width, height } = read(file);

    expect([width, height]).toEqual([size, size]);
  });

  it.each(ICONS)("%s shows the yellow triangle and the light bars", (file) => {
    const colors = new Set(pixelsOf(read(file)).map((p) => hex(p.color)));

    expect([...colors]).toEqual(
      expect.arrayContaining(["#000000", "#ffd83d", "#f1f1ee"]),
    );
  });

  // A platform cuts a maskable icon to its own shape and fills nothing in.
  it("fills the maskable icon to the edges, with no transparency", () => {
    const image = read("icon-maskable-512.png");
    const pixels = pixelsOf(image);
    const corners = [
      [0, 0],
      [511, 0],
      [0, 511],
      [511, 511],
    ].map(([x = 0, y = 0]) => hex(image.pixel(x, y)));

    expect(pixels.filter((p) => p.color[3] !== 255)).toEqual([]);
    expect(corners).toEqual(["#000000", "#000000", "#000000", "#000000"]);
  });

  // The safe zone: the central circle of 80 % of the width.
  it("keeps the artwork of the maskable icon within the safe circle", () => {
    const outside = pixelsOf(read("icon-maskable-512.png")).filter(
      ({ x, y, color }) =>
        hex(color) !== "#000000" &&
        Math.hypot(x + 0.5 - 256, y + 0.5 - 256) > 0.4 * 512,
    );

    expect(outside).toEqual([]);
  });
});

describe("page that shows one icon", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>é</title></svg>';

  it("draws an icon that is not maskable at its full size", () => {
    const page = iconPage(svg, { size: 192, maskable: false });

    expect(page).toContain('width="192" height="192"');
    expect(page).toContain("margin:0px");
  });

  it("draws a maskable icon at 80 % with a margin, on a black page", () => {
    const page = iconPage(svg, { size: 512, maskable: true });
    const margin = /margin:([\d.]+)px/.exec(page)?.[1];

    expect(page).toContain('width="409.6" height="409.6"');
    expect(Number(margin)).toBeCloseTo(51.2);
    expect(page).toContain("background:#000000");
  });

  it("holds the svg as a base64 data URL", () => {
    const page = iconPage(svg, { size: 192, maskable: false });
    const data = /src="data:image\/svg\+xml;base64,([^"]*)"/.exec(page)?.[1];

    expect(Buffer.from(data ?? "", "base64").toString()).toBe(svg);
  });
});
