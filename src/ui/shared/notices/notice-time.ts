// How long a Notice stays on the screen (ERR-6). What stops its time, such as a
// pointer over it, is for each UI to say.
import { CODES } from "../../../core/codes.ts";
import type { Notice } from "../../../core/notices.ts";

/** How long a warning is shown in all (ERR-6). */
const WARNING_MS = 6_000;

/**
 * How much of that time each warning has left once it has been shown. It is
 * the Notice's own, not the component's: a warning that newer Notices push out
 * loses its component and comes back with another one.
 */
const timeLeftMs = new WeakMap<Notice, number>();

/**
 * Runs the time that `notice` has left, and calls `onend` when it is over. The
 * caller runs what it gets back to stop the time, which the next call goes on
 * with. An error, and a warning that the catalog keeps until it is closed, have
 * no time and give nothing back.
 */
export function runNoticeTime(
  notice: Notice,
  onend: () => void,
): (() => void) | undefined {
  const { level, staysUntilClosed } = CODES[notice.code];
  if (level === "error" || staysUntilClosed) return;
  const leftMs = timeLeftMs.get(notice) ?? WARNING_MS;
  const startedAt = performance.now();
  const timer = setTimeout(onend, leftMs);
  return () => {
    clearTimeout(timer);
    timeLeftMs.set(notice, leftMs - (performance.now() - startedAt));
  };
}
