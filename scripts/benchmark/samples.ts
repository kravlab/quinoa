// The words that the lookup measurement clicks, taken from the generated data.
import { inflections } from "./hunspell.ts";

/** How many words of each kind a sample holds at most. */
const SAMPLE_SIZE = 200;

/** Up to 200 of `items`, spread evenly from the first to the end. */
export function spread<T>(items: readonly T[]): T[] {
  const length = Math.min(SAMPLE_SIZE, items.length);
  return Array.from(
    { length },
    (_, index) => items[Math.floor((index * items.length) / length)]!,
  );
}

/**
 * Up to 200 different forms, spread over the entries, that are no Headword and
 * no synonym, so that only the generated forms can find them.
 */
export function formSample(
  entries: readonly { headword: string; flags: string }[],
  written: ReadonlySet<string>,
): string[] {
  const found = new Set<string>();
  entries.forEach(({ headword, flags }, index) => {
    const forms = inflections(headword, flags).filter(
      (form) => !written.has(form),
    );
    // Another rule's form from entry to entry, not always the first.
    if (forms.length > 0) found.add(forms[index % forms.length]!);
  });
  return spread([...found]);
}
