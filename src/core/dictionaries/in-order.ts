// Ordering some items of a list among themselves (DICT-25).

/**
 * `items` with those that `ids` names in the order of `ids`. They share the places
 * they have now, so that every other item keeps its own. An id that no item has
 * changes nothing.
 */
export function inOrder<Item extends { readonly id: string }>(
  items: readonly Item[],
  ids: readonly string[],
): readonly Item[] {
  const named = ids.flatMap((id) => items.find((item) => item.id === id) ?? []);
  const next = named.values();
  return items.map((item) =>
    named.includes(item) ? (next.next().value ?? item) : item,
  );
}
