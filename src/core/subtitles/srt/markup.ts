// The markup of SRT text: what it makes of a Cue's lines (SUB-16, SUB-20 to SUB-23).
import type { StyledRun } from "../model.ts";
import { decodeEntities } from "./entities.ts";
import { fontColour } from "./font-colour.ts";
import { tokenize, type Token } from "./tokens.ts";

/** Whether a token shows something: a line without one counts as blank. */
function isContent(token: Token): boolean {
  return token.kind === "text"
    ? token.text.trim() !== ""
    : token.name === "br" && !token.closing;
}

/** Whether anything is left of a line without its tags (SUB-16). */
export function hasText(line: string): boolean {
  return tokenize(line).some(isContent);
}

/**
 * The styled text of a Cue's lines; no style outlives the Cue. A line with
 * nothing but tags applies them and adds no line.
 */
export function renderCue(lines: readonly string[]): StyledRun[] {
  const runs: StyledRun[] = [];
  // One counter per property: the style is on while its count is above 0.
  const open = { i: 0, b: 0, u: 0 };
  // The colours of the open <font> tags, the one in force last.
  const colours: (string | null)[] = [];

  /** Adds text in the style in force, joining the run of the same style. */
  function write(text: string): void {
    if (text === "") return;
    const style = {
      italic: open.i > 0,
      bold: open.b > 0,
      underline: open.u > 0,
      colour: colours.at(-1) ?? null,
    };
    const last = runs.at(-1);
    if (
      last?.italic === style.italic &&
      last.bold === style.bold &&
      last.underline === style.underline &&
      last.colour === style.colour
    ) {
      runs[runs.length - 1] = { ...last, text: last.text + text };
    } else {
      runs.push({ text, ...style });
    }
  }

  /** Applies a tag; one that means nothing here is just left out. */
  function apply({ closing, name, attributes }: Token & { kind: "tag" }): void {
    if (name === "i" || name === "b" || name === "u") {
      open[name] = Math.max(0, open[name] + (closing ? -1 : 1));
    } else if (name === "br") {
      if (!closing) write("\n");
    } else if (name === "font") {
      if (closing) colours.pop();
      // Without a known colour it pushes the one in force, so that its
      // closing tag never takes off the colour of another tag.
      else colours.push(fontColour(attributes) ?? colours.at(-1) ?? null);
    }
  }

  let started = false;
  for (const line of lines) {
    const tokens = tokenize(line);
    const shown = tokens.some(isContent);
    // The break takes the style in force before the tags of this line.
    if (shown && started) write("\n");
    for (const token of tokens) {
      if (token.kind === "tag") apply(token);
      else if (shown) write(decodeEntities(token.text));
    }
    started ||= shown;
  }
  return runs;
}
