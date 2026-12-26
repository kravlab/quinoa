// The .aff: the affix rules of a Hunspell dictionary and the options they depend
// on.
import { linesOf, optionsOf, tableOf } from "./affix-lines.ts";
import { readRules, type RulesByFlag } from "./affix-rules.ts";
import { compileConversion, type Convert } from "./conversion.ts";
import {
  decodersOf,
  withoutMark,
  type DecoderFor,
  type FileDecoders,
} from "./encoding.ts";
import { splitterOf, type SplitFlags } from "./flags.ts";

/** What an .aff says. */
export interface AffixFile extends FileDecoders {
  /** The flags that a field after "/" stands for. */
  readonly flagsOf: SplitFlags;
  /** The flags of an entry that has no forms, which no user would look up. */
  readonly formless: ReadonlySet<string>;
  /** The affixes a word can have two of: the suffixes, unless COMPLEXPREFIXES. */
  readonly stacking: RulesByFlag;
  /** Those on the other side of the word, of which it can have one. */
  readonly opposite: RulesByFlag;
  /** Changes a finished form into the text it stands for (OCONV). */
  readonly convert: Convert;
}

/**
 * Reads the content of an .aff. Options and tables that forms do not depend on
 * are ignored, whatever they hold. Throws DamagedHunspell for the others.
 */
export function readAffixFile(
  content: Uint8Array,
  decoderFor: DecoderFor,
): AffixFile {
  const bytes = withoutMark(content);
  const { decode, decodeFlags } = decodersOf(bytes, decoderFor);
  const lines = linesOf(decode(bytes));
  const flagLines =
    decodeFlags === decode ? lines : linesOf(decodeFlags(bytes));
  const options = optionsOf(flagLines);
  const splitFlags = splitterOf(options.get("FLAG"));
  const aliases = tableOf(flagLines, options, "AF", 2).map(([, list]) =>
    splitFlags(list!),
  );
  /** With AF, entries and affixes have the number of a list, not the list. */
  const flagsOf = (list: string) =>
    aliases.length === 0
      ? splitFlags(list)
      : (aliases[Number.parseInt(list, 10) - 1] ?? []);
  /** The flag that is the value of an option, if the option is there. */
  const flagOf = (option: string) =>
    splitFlags(options.get(option)?.value ?? "")[0];
  const onlyInCompound = flagOf("ONLYINCOMPOUND");
  const { suffixes, prefixes } = readRules(
    { lines, flagLines },
    {
      splitFlags,
      flagsOf,
      fullStrip: options.has("FULLSTRIP"),
      circumfix: flagOf("CIRCUMFIX"),
      needsAffix: flagOf("NEEDAFFIX") ?? flagOf("PSEUDOROOT"),
      onlyInCompound,
    },
  );
  const [stacking, opposite] = options.has("COMPLEXPREFIXES")
    ? [prefixes, suffixes]
    : [suffixes, prefixes];
  return {
    decode,
    decodeFlags,
    flagsOf,
    formless: new Set(
      [flagOf("FORBIDDENWORD"), onlyInCompound].filter(
        (flag) => flag !== undefined,
      ),
    ),
    stacking,
    opposite,
    convert: compileConversion(
      tableOf(lines, options, "OCONV", 3).map(([, pattern, output]) => [
        pattern!,
        output!,
      ]),
    ),
  };
}
