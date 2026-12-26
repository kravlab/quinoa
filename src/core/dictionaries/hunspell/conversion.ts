// The OCONV table: how a form is changed before anyone sees it, as a straight
// apostrophe into a curly one.

/** Changes a text. */
export type Convert = (text: string) => string;

/** What replaces a pattern, by where in the text the pattern may be. */
interface Outputs {
  anywhere?: string;
  start?: string;
  end?: string;
  whole?: string;
}

/** In a pattern and its output "_" stands for a space, except at the ends. */
const withSpaces = (text: string) => text.replaceAll("_", " ");

/** The output for a match, the one bound to the most ends of the text first. */
function outputAt(outputs: Outputs, atStart: boolean, atEnd: boolean) {
  return (
    (atStart && atEnd ? outputs.whole : undefined) ??
    (atEnd ? outputs.end : undefined) ??
    (atStart ? outputs.start : undefined) ??
    outputs.anywhere
  );
}

/**
 * The conversion by a table of patterns and their outputs. A pattern that starts
 * with "_" matches only at the start of the text, one that ends with it only at
 * the end. At each place the longest pattern that matches is used, and the text
 * goes on after it.
 */
export function compileConversion(
  table: readonly (readonly [pattern: string, output: string])[],
): Convert {
  const patterns = new Map<string, Outputs>();
  for (const [written, output] of table) {
    const [, start, pattern, end] = /^(_?)(.*?)(_?)$/su.exec(written)!;
    const key = withSpaces(pattern!);
    const outputs = patterns.get(key) ?? {};
    const place = start ? (end ? "whole" : "start") : end ? "end" : "anywhere";
    outputs[place] = withSpaces(output);
    patterns.set(key, outputs);
  }
  // A pattern of nothing would match everywhere without getting any further.
  patterns.delete("");
  // Most files have no table, and this runs for every form.
  if (patterns.size === 0) return (text) => text;
  const lengths = [
    ...new Set(Array.from(patterns.keys(), ({ length }) => length)),
  ].toSorted((a, b) => b - a);

  /** The longest match at this place, as its length and its output. */
  function matchAt(text: string, at: number): [number, string] | null {
    for (const length of lengths) {
      const outputs = patterns.get(text.slice(at, at + length));
      if (!outputs) continue;
      const output = outputAt(outputs, at === 0, at + length === text.length);
      if (output !== undefined) return [length, output];
    }
    return null;
  }

  return (text) => {
    let converted = "";
    for (let at = 0; at < text.length;) {
      const [length, output] = matchAt(text, at) ?? [1, text[at]!];
      converted += output;
      at += length;
    }
    return converted;
  };
}
