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
   * Makes the forms of an entry in steps, each only when it is asked for, so that a
   * caller who stops early saves the work, and one who goes on can let others work
   * in between. A step tries one rule, or one flag that has none, and gives the
   * form it made, or null when it made none: an .aff can hold any number of rules
   * that never fit. No form is empty or the word itself, but one that several rules
   * make comes each time: to remember them all could take any memory. A word that
   * is only valid with an affix has its forms all the same.
   *
   * The order: by the flags of the entry and, for each flag, by its rules in the
   * .aff, the rules of the stack first. After a form with one affix come the same
   * with each opposite affix, then those with each second affix of the stack that
   * the first allows, each followed by itself with the opposite ones. After a form
   * with an opposite affix come those with the stacks which that one allows, also
   * when the word takes the opposite affix only together with them.
   */
  stepsOf(entry: HunspellEntry): Iterable<string | null>;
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
    stepsOf: (entry) => finishedSteps(entry, file),
  };
}

/** The steps with the output conversion, and null for the word itself and nothing. */
function* finishedSteps(
  entry: HunspellEntry,
  file: AffixFile,
): Generator<string | null> {
  const none = new Set(["", entry.word, file.convert(entry.word)]);
  for (const made of stepsOf(entry, file)) {
    const form = made === null ? null : file.convert(made);
    yield form === null || none.has(form) ? null : form;
  }
}

/** The steps of an entry as the rules make them, before the output conversion. */
function* stepsOf(
  { word, flags }: HunspellEntry,
  { stacking, opposite, formless }: AffixFile,
): Generator<string | null> {
  if (flags.some((flag) => formless.has(flag))) return;
  for (const flag of flags) {
    for (const made of stacked(stacking, flag, word)) {
      if (made === null) {
        yield null;
        continue;
      }
      const [stack, form] = made;
      yield fit(stack) ? form : null;
      // A flag that is in two of the lists is tried twice: to find such flags would
      // go through all lists within one step.
      for (const others of [flags, ...stack.map((rule) => rule.continuation)]) {
        for (const other of others) {
          for (const both of joined(opposite.get(other), form)) {
            yield both !== null && fit(stack, both[0]) ? both[1] : null;
          }
        }
      }
    }
    for (const rule of opposite.get(flag) ?? []) {
      const form = applied(rule, word);
      yield form !== null && fit([], rule) ? form : null;
      // Also when the word alone does not take the rule: what counts is the word
      // with the affixes of the stack, which can meet another condition.
      for (const next of rule.continuation) {
        for (const made of stacked(stacking, next, word)) {
          const both = made && applied(rule, made[1]);
          yield made !== null && fit(made[0], rule) ? both : null;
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
 * The word with each rule of the flag, each followed by the same form with every
 * second affix which that rule allows; null for a rule that it does not take and
 * for a flag without rules.
 */
function* stacked(
  rules: RulesByFlag,
  flag: string,
  word: string,
): Generator<[AffixRule[], string] | null> {
  for (const one of joined(rules.get(flag), word)) {
    if (one === null) {
      yield null;
      continue;
    }
    const [first, form] = one;
    yield [[first], form];
    for (const next of first.continuation) {
      for (const two of joined(rules.get(next), form)) {
        yield two && [[first, two[0]], two[1]];
      }
    }
  }
}

/** The word with each of the rules; null for one it does not take and for none. */
function* joined(
  rules: readonly AffixRule[] = [],
  word: string,
): Generator<[AffixRule, string] | null> {
  if (rules.length === 0) yield null;
  for (const rule of rules) {
    const form = applied(rule, word);
    yield form === null ? null : [rule, form];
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
