// The affix expander of DICT-21: which inflected forms a Hunspell dictionary makes
// of its words.
import { readAffixFile, type AffixFile } from "./affix-file.ts";
import type { AffixRule, RulesByFlag } from "./affix-rules.ts";
import type { DecoderFor } from "./encoding.ts";
import { readWordList, type HunspellEntry } from "./word-list.ts";

export type { HunspellEntry } from "./word-list.ts";

/*!
 * @license
 * The affix rules in this folder are derived from hunspell-reader 10.7.0.
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2016 Jason Dent
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * The rules of an opened .aff. A word can have two suffixes and one prefix, or
 * with COMPLEXPREFIXES two prefixes and one suffix. Below, the affixes on the side
 * that can have two are the stack, and the one on the other side is opposite.
 */
export interface Affixes {
  /**
   * Reads the .dic that belongs to the .aff, from chunks that are cut anywhere and
   * whose bytes do not change. It gives batches, some of them empty, in the order
   * of the file. Throws DamagedHunspell for what is no .dic, also after the last
   * batch, so nothing given before may be kept then.
   */
  entriesOf(
    chunks: AsyncIterable<Uint8Array>,
  ): AsyncGenerator<readonly HunspellEntry[]>;
  /**
   * Makes the forms of an entry, each only when it is asked for, so that a caller
   * who stops early saves the work. They are distinct and never empty or the word
   * itself. A word that is only valid with an affix has its forms all the same.
   *
   * The order: by the flags of the entry and, for each flag, by its rules in the
   * .aff, the rules of the stack first. After a form with one affix come the same
   * with each opposite affix, then those with each second affix of the stack that
   * the first allows, each followed by itself with the opposite ones. After a form
   * with an opposite affix come those with the stacks which only that one allows.
   * A form made twice stays where it was first.
   */
  formsOf(entry: HunspellEntry): Iterable<string>;
}

/**
 * Opens the content of an .aff. Throws DamagedHunspell when Hunspell would refuse
 * one of the lines that forms depend on, or nobody knows the encoding.
 */
export function openAffixes(
  bytes: Uint8Array,
  decoderFor: DecoderFor,
): Affixes {
  const file = readAffixFile(bytes, decoderFor);
  return {
    entriesOf: (chunks) => readWordList(chunks, file),
    formsOf: (entry) => distinctForms(entry, file),
  };
}

/** The forms of an entry once each, without the word itself and nothing. */
function* distinctForms(entry: HunspellEntry, file: AffixFile) {
  const known = new Set(["", entry.word, file.convert(entry.word)]);
  for (const made of formsOf(entry, file)) {
    const form = file.convert(made);
    if (known.has(form)) continue;
    known.add(form);
    yield form;
  }
}

/** The forms of an entry as the rules make them, before the output conversion. */
function* formsOf(
  { word, flags }: HunspellEntry,
  { stacking, opposite, formless }: AffixFile,
) {
  if (flags.some((flag) => formless.has(flag))) return;
  for (const flag of flags) {
    for (const [stack, form] of stacked(stacking, flag, word)) {
      if (fit(stack)) yield form;
      const allowed = stack.flatMap(({ continuation }) => continuation);
      for (const other of new Set([...flags, ...allowed])) {
        for (const [rule, both] of joined(opposite.get(other), form)) {
          if (fit(stack, rule)) yield both;
        }
      }
    }
    for (const [rule, form] of joined(opposite.get(flag), word)) {
      if (fit([], rule)) yield form;
      for (const next of rule.continuation) {
        for (const [stack, stem] of stacked(stacking, next, word)) {
          const both = applied(rule, stem);
          if (both !== null && fit(stack, rule)) yield both;
        }
      }
    }
  }
}

/** Whether a word can have exactly these affixes and no other. */
function fit(stack: readonly AffixRule[], opposite?: AffixRule): boolean {
  if (stack.some(({ circumfix }) => circumfix) !== !!opposite?.circumfix) {
    return false;
  }
  const affixes = opposite === undefined ? stack : [opposite, ...stack];
  if (affixes.every(({ needsAffix }) => needsAffix)) return false;
  const bothSides = opposite !== undefined && stack.length > 0;
  return !bothSides || affixes.every(({ crosses }) => crosses);
}

/**
 * The word with each rule of the flag that it takes, each followed by the same
 * form with every second affix which that rule allows.
 */
function* stacked(
  rules: RulesByFlag,
  flag: string,
  word: string,
): Generator<[AffixRule[], string]> {
  for (const [first, form] of joined(rules.get(flag), word)) {
    yield [[first], form];
    for (const next of first.continuation) {
      for (const [second, longer] of joined(rules.get(next), form)) {
        yield [[first, second], longer];
      }
    }
  }
}

/** The word with each of the rules that it takes. */
function* joined(
  rules: readonly AffixRule[] = [],
  word: string,
): Generator<[AffixRule, string]> {
  for (const rule of rules) {
    const form = applied(rule, word);
    if (form !== null) yield [rule, form];
  }
}

/** The word with the affix of the rule, or null when it does not take it. */
function applied(rule: AffixRule, word: string): string | null {
  const { prefix, strip, keepsWord, append, condition } = rule;
  if (!(prefix ? word.startsWith(strip) : word.endsWith(strip))) return null;
  if (keepsWord && word.length === strip.length) return null;
  if (condition !== null && !condition.test(word)) return null;
  return prefix
    ? append + word.slice(strip.length)
    : word.slice(0, word.length - strip.length) + append;
}
