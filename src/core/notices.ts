// The queue of Notices of ERR-5. What a Notice looks like and when a warning one
// hides itself belong to the UI (ERR-6).
import type { CodeId, CodeParams, Report } from "./codes.ts";
import { createValue, type Observable } from "./observable.ts";

/** A report being shown; the id names this one Notice to close it. */
export type Notice = Report & { readonly id: number };

/** The Notices there are now. */
export interface Notices {
  /** The Notices to show, newest first. */
  readonly visible: Observable<readonly Notice[]>;
  /**
   * Puts a Notice on top, unless one with the same code and parameters is
   * already shown or waiting.
   */
  add(report: Report): void;
  /**
   * Removes the Notice with this id, so that a waiting one can show; an unknown
   * id changes nothing.
   */
  close(id: number): void;
  /**
   * Closes every Notice of a code whose cause is gone (ERR-6); with `params`,
   * only those that have these values among their parameters.
   */
  closeAll<Code extends CodeId>(
    code: Code,
    params?: Partial<CodeParams[Code]>,
  ): void;
}

/** How many Notices are visible at most (ERR-5). */
const VISIBLE_LIMIT = 3;

/**
 * Whether two values of code parameters have the same content. Parameters are
 * plain data: primitives, arrays and objects of them.
 */
function isSameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const entries = Object.entries(a);
  const other = new Map(Object.entries(b));
  return (
    entries.length === other.size &&
    entries.every(([key, value]) => isSameData(value, other.get(key)))
  );
}

/** An empty queue of Notices. */
export function createNotices(): Notices {
  const visible = createValue<readonly Notice[]>([]);
  let queue: readonly Notice[] = [];
  let nextId = 0;
  /** Replaces the queue, newest first, and shows the top of it. */
  const keep = (next: readonly Notice[]) => {
    queue = next;
    visible.set(queue.slice(0, VISIBLE_LIMIT));
  };
  /** Removes the Notices that `isGone` picks. */
  const remove = (isGone: (notice: Notice) => boolean) => {
    const rest = queue.filter((notice) => !isGone(notice));
    // Each slice is a new array, which the store would report as a change.
    if (rest.length < queue.length) keep(rest);
  };
  return {
    visible,
    add(report) {
      const repeats = queue.some(
        (notice) =>
          notice.code === report.code &&
          isSameData(notice.params, report.params),
      );
      if (!repeats) keep([{ ...report, id: nextId++ }, ...queue]);
    },
    close(id) {
      remove((notice) => notice.id === id);
    },
    closeAll(code, params = {}) {
      const wanted = Object.entries(params);
      remove((notice) => {
        if (notice.code !== code) return false;
        const present = new Map<string, unknown>(Object.entries(notice.params));
        return wanted.every(([key, value]) =>
          isSameData(value, present.get(key)),
        );
      });
    },
  };
}
