// Which Tabs an open pop-up has, and in which order, once the Translation sources have
// changed (POP-26, POP-27).
import type { TranslationSource } from "./translation-source.ts";

/** A Tab, of whatever kind, with what it stands for. */
export interface PlacedTab<T> {
  readonly tab: T;
  /** The source that it stands for, or the last one that it stood for. */
  readonly source: TranslationSource;
  /** Whether `source` is there; a Tab without it stays only for its article. */
  readonly hasSource: boolean;
}

/** Whether both are the same source, or imports of the same thing (DICT-31). */
const isSameThing = (one: TranslationSource, other: TranslationSource) =>
  one.id === other.id ||
  (one.original !== undefined && one.original === other.original);

/**
 * The Tabs for `sources`, in their order, after those of `before`; the `tab` of a new
 * one is null. A Tab whose source goes stays only when `staysFor` says so, and from
 * then on without a source: right behind the Tab that was before it, or first when
 * none of those before it is left. It takes over its source when that is back, or a
 * new import of the same thing. A new import that finds no such Tab gets a new one in
 * the place of the older one.
 */
export function arrangeTabs<T>(
  before: readonly PlacedTab<T>[],
  sources: readonly TranslationSource[],
  staysFor: (tab: T) => boolean,
): readonly PlacedTab<T | null>[] {
  /** What has the place of each of `before` now; nothing has that of some that go. */
  const successors = new Map<PlacedTab<T>, PlacedTab<T | null>>();
  /** Whether the source of a Tab was there and still is. */
  const keepsSource = ({ hasSource, source }: PlacedTab<T>) =>
    hasSource && sources.some(({ id }) => id === source.id);
  /** Whether a Tab stays, with a source or without. */
  const stays = (one: PlacedTab<T>) =>
    !one.hasSource || keepsSource(one) || staysFor(one.tab);

  const all: PlacedTab<T | null>[] = sources.map((source) => {
    const older =
      before.find((one) => one.hasSource && one.source.id === source.id) ??
      before.find(
        (one) =>
          !keepsSource(one) &&
          !successors.has(one) &&
          isSameThing(one.source, source),
      );
    const tab = older && stays(older) ? older.tab : null;
    const next = { tab, source, hasSource: true };
    if (older) successors.set(older, next);
    return next;
  });
  before.forEach((one, at) => {
    if (successors.has(one) || !stays(one)) return;
    const previous = before.slice(0, at).findLast((it) => successors.has(it));
    const next = { ...one, hasSource: false };
    successors.set(one, next);
    const place = previous ? all.indexOf(successors.get(previous)!) + 1 : 0;
    all.splice(place, 0, next);
  });
  return all;
}
