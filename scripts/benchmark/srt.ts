// The long SRT of the benchmark data, of the words of its dictionary.
import type { Random } from "./words.ts";

/** A time in the form of SRT, from milliseconds; the hours do not wrap. */
function time(milliseconds: number): string {
  /** A number with at least two digits, as the parts of an SRT time are written. */
  const two = (value: number) => String(value).padStart(2, "0");
  const seconds = Math.floor(milliseconds / 1000);
  const clock = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  const rest = String(milliseconds % 1000).padStart(3, "0");
  return `${clock.map(two).join(":")},${rest}`;
}

/** A line of 2 to 5 words as a sentence, at times with a comma or in italics. */
function line(random: Random, vocabulary: readonly string[]): string {
  const said = Array.from(
    { length: 2 + random(4) },
    () => vocabulary[random(vocabulary.length)]!,
  );
  if (random(4) === 0) said[0] += ",";
  const joined = said.join(" ");
  const sentence = `${joined[0]!.toUpperCase()}${joined.slice(1)}${".?!"[random(3)]}`;
  return random(12) === 0 ? `<i>${sentence}</i>` : sentence;
}

/** An SRT of `cues` Cues of 1 or 2 lines, each after the one before it. */
export function srtText(
  random: Random,
  vocabulary: readonly string[],
  cues: number,
): string {
  let end = 0;
  return Array.from({ length: cues }, (_, index) => {
    const start = end + 100 + random(2000);
    end = start + 1000 + random(4000);
    const lines = Array.from({ length: 1 + random(2) }, () =>
      line(random, vocabulary),
    );
    const block = [index + 1, `${time(start)} --> ${time(end)}`, ...lines];
    return `${block.join("\r\n")}\r\n`;
  }).join("\r\n");
}
