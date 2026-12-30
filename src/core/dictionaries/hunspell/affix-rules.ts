// The SFX and PFX tables of an .aff: the rules that make forms.
import { fieldsOf, rowsAfter } from "./affix-lines.ts";
import { compileCondition } from "./conditions.ts";
import type { SplitFlags } from "./flags.ts";

/** One way to make a form: what is taken off a word and what is put there. */
export interface AffixRule {
  /** Whether it changes the start of a word, not its end. */
  readonly prefix: boolean;
  /** Whether it goes together with an affix on the other side of the word. */
  readonly crosses: boolean;
  readonly strip: string;
  /** Whether something of the word has to be left: not with FULLSTRIP. */
  readonly keepsWord: boolean;
  readonly append: string;
  /** The flags of the rules that the word with this affix takes besides. */
  readonly continuation: readonly string[];
  /** Whether it needs such an affix on the other side of the word (CIRCUMFIX). */
  readonly circumfix: boolean;
  /** Whether a word cannot have it as its only affix (NEEDAFFIX). */
  readonly needsAffix: boolean;
  /**
   * What the word has to match before anything is taken off, or null for every
   * word. Rules with the same condition share one expression.
   */
  readonly condition: RegExp | null;
}

/** The rules of each flag, in the order of the file. */
export type RulesByFlag = ReadonlyMap<string, readonly AffixRule[]>;

/** The text of an .aff, line by line. */
export interface AffixText {
  readonly lines: readonly string[];
  /** The same lines, for the flags in them: these can have another encoding. */
  readonly flagLines: readonly string[];
}

/** What the options of an .aff say about its rules. */
export interface RuleOptions {
  /** Splits the name of a table, which is always a flag itself. */
  readonly splitFlags: SplitFlags;
  /** The flags that the field after "/" stands for. */
  readonly flagsOf: SplitFlags;
  readonly fullStrip: boolean;
  /** The flags with a meaning of their own, each undefined when not in use. */
  readonly circumfix: string | undefined;
  readonly needsAffix: string | undefined;
  readonly onlyInCompound: string | undefined;
}

/** Strip and append write "0" when there is nothing. */
const affixText = (field: string) => (field === "0" ? "" : field);

/** An affix and, after the first "/", the list of its flags. */
function affixAndFlags(field: string): [affix: string, flags: string] {
  const slash = field.indexOf("/");
  return slash < 0
    ? [field, ""]
    : [field.slice(0, slash), field.slice(slash + 1)];
}

/** Reads all rules, by their flag. Throws DamagedHunspell for a broken table. */
export function readRules(
  { lines, flagLines }: AffixText,
  options: RuleOptions,
): { suffixes: RulesByFlag; prefixes: RulesByFlag } {
  const suffixes = new Map<string, AffixRule[]>();
  const prefixes = new Map<string, AffixRule[]>();
  const conditions = new Map<string, RegExp>();

  /** The expression of a condition, which very many rules can have in common. */
  function conditionOf(text: string, prefix: boolean, line: number) {
    if (text === ".") return null;
    const key = `${prefix ? "^" : "$"}${text}`;
    const known = conditions.get(key) ?? compileCondition(text, prefix, line);
    conditions.set(key, known);
    return known;
  }

  for (let index = 0; index < lines.length; index += 1) {
    const kind = flagLines[index]!.slice(0, 4).trimEnd();
    if (kind !== "SFX" && kind !== "PFX") continue;
    const prefix = kind === "PFX";
    const rules = prefix ? prefixes : suffixes;
    const [, name = "", crosses = "", size] = fieldsOf(flagLines[index]!);
    const [flag = ""] = splitFlag(name, options);
    const own = rules.get(flag) ?? [];
    rules.set(flag, own);
    const rows = rowsAfter(
      flagLines,
      index + 1,
      size,
      ([, rowName, , affix]) =>
        affix !== undefined && splitFlag(rowName!, options)[0] === flag,
    );
    for (const row of rows) {
      index += 1;
      const texts = lines === flagLines ? row : fieldsOf(lines[index]!);
      const continuation = options.flagsOf(affixAndFlags(row[3]!)[1]);
      /** Whether the affix has the flag, if the file has such a flag at all. */
      const has = (mark: string | undefined) =>
        mark !== undefined && continuation.includes(mark);
      // No word but a part of a compound can have it, and those are not made.
      if (has(options.onlyInCompound)) continue;
      own.push({
        prefix,
        crosses: crosses.startsWith("Y"),
        strip: affixText(texts[2]!),
        keepsWord: !options.fullStrip,
        append: affixText(affixAndFlags(texts[3]!)[0]),
        continuation,
        circumfix: has(options.circumfix),
        needsAffix: has(options.needsAffix),
        condition: conditionOf(texts[4] ?? ".", prefix, index + 1),
      });
    }
  }
  return { suffixes, prefixes };
}

/** The flag that names a table, as a list of at most one. */
const splitFlag = (name: string, { splitFlags }: RuleOptions) =>
  splitFlags(name).slice(0, 1);
