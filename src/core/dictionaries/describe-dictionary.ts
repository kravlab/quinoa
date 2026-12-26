// What an imported dictionary says of itself, read back from what the shared
// writer has kept in `meta` (DICT-6).
import { META } from "./dictionary-file.ts";
import { dictionaryFormat } from "./dictionary-formats.ts";
import type { StoredDictionary } from "./dictionary-store.ts";
import type { FormsFailureReason } from "./forms-failure.ts";

/**
 * Describes the dictionary with this id by all of its `meta`. Throws when a value
 * is missing that every dictionary has, or when the app does not know the format.
 */
export function describeDictionary(
  id: string,
  meta: ReadonlyMap<string, string>,
): StoredDictionary {
  /** A value that every dictionary has. */
  const valueOf = (name: string): string => {
    const value = meta.get(name);
    if (value === undefined) {
      throw new Error(`The dictionary has no "${name}".`);
    }
    return value;
  };
  const format = valueOf(META.format);
  const prefix = `${dictionaryFormat(format).metadataPrefix}.`;
  // Only the shared writer sets it, to one of these.
  const withoutForms = meta.get(META.withoutForms) as
    FormsFailureReason | undefined;
  return {
    id,
    name: valueOf(META.name),
    format,
    metadata: Object.fromEntries(
      Array.from(meta)
        .filter(([name]) => name.startsWith(prefix))
        .map(([name, value]) => [name.slice(prefix.length), value]),
    ),
    keyNormalizerVersion: Number(valueOf(META.keyNormalizerVersion)),
    ...(withoutForms !== undefined && { withoutForms }),
  };
}
