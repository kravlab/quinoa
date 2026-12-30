// Reads the generated benchmark data for its test, from the formats alone.
import { gunzipSync } from "node:zlib";

import { benchmarkFiles } from "../../scripts/benchmark-data.ts";

export const small = { entries: 500, cues: 120 };
export const data = benchmarkFiles(small);

/** The content of the generated file `name`, unpacked if it is packed. */
export function text(name: string, files = data.files): string {
  const bytes = files.get(name);
  if (!bytes) throw new Error(`no file ${name}`);
  const packed = /\.(gz|dz)$/.test(name);
  return (packed ? gunzipSync(bytes) : bytes).toString("utf8");
}

/** The words of an `.idx` or `.syn` whose records end with `numbers` bytes. */
export function words(name: string, numbers: number): string[] {
  const bytes = gunzipSync(data.files.get(name)!);
  const found: string[] = [];
  for (let start = 0; start < bytes.length;) {
    const end = bytes.indexOf(0, start);
    found.push(bytes.toString("utf8", start, end));
    start = end + 1 + numbers;
  }
  return found;
}

/** The articles of the `.dict`, cut out by the offsets and sizes of `.idx`. */
export function articles(): string[] {
  const idx = gunzipSync(data.files.get("benchmark.idx.gz")!);
  const dict = gunzipSync(data.files.get("benchmark.dict.dz")!);
  const found: string[] = [];
  for (let start = 0; start < idx.length;) {
    const end = idx.indexOf(0, start) + 1;
    const offset = idx.readUInt32BE(end);
    const size = idx.readUInt32BE(end + 4);
    found.push(dict.toString("utf8", offset, offset + size));
    start = end + 8;
  }
  return found;
}

/**
 * For each form that the written .aff and .dic give, the Headwords it is of: a
 * reading of the format that knows only what these files use.
 */
export function formsOfPair(): Map<string, string[]> {
  const rules = text("benchmark.aff")
    .split("\n")
    .map((line) => line.split(" "))
    .filter((fields) => fields.length === 5)
    .map(([kind, flag, strip, add, condition]) => ({
      prefix: kind === "PFX",
      flag: flag!,
      strip: strip === "0" ? "" : strip!,
      add: add!,
      condition: new RegExp(`${condition}$`),
    }));
  const found = new Map<string, string[]>();
  for (const line of text("benchmark.dic").trimEnd().split("\n").slice(1)) {
    const [word = "", flags = ""] = line.split("/");
    const own = rules.filter((rule) => flags.includes(rule.flag));
    const suffixed = own
      .filter((rule) => !rule.prefix && rule.condition.test(word))
      .map((rule) => word.slice(0, -rule.strip.length || undefined) + rule.add);
    const prefixed = own
      .filter((rule) => rule.prefix)
      .flatMap((rule) => [word, ...suffixed].map((form) => rule.add + form));
    for (const form of [...suffixed, ...prefixed]) {
      found.set(form, [...(found.get(form) ?? []), word]);
    }
  }
  return found;
}
