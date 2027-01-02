// What the committed build.sh of the decoder builds. It is the source of truth of the
// versions, as it has to stand alone as the shipped source (ADR 0005).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { root } from "./fixture-tree.ts";

/** The directory the site serves as the source of exactly this build. */
export const sources = join(root, "public/decoder-source");

/** Reads one file of the corresponding source as text. */
export function source(file: string): string {
  return readFileSync(join(sources, file), "utf8");
}

/** What build.sh sets `variable` to. */
function setByBuild(variable: string): string {
  const line = new RegExp(`^${variable}=(\\S+)$`, "m");
  const [, value] = source("build.sh").match(line)!;
  return value!;
}

export const emscripten = setByBuild("EMSCRIPTEN");
export const ffmpeg = setByBuild("FFMPEG");
export const libavjs = setByBuild("LIBAVJS");
export const emfiberthreads = setByBuild("EMFT");

/** The name that the three built files share. */
export const builtName = `libav-${libavjs}-${setByBuild("VARIANT")}`;

/** The three built files, as `readdir` sorts them. */
export const builtFiles = [
  `${builtName}.mjs`,
  `${builtName}.wasm.mjs`,
  `${builtName}.wasm.wasm`,
];
