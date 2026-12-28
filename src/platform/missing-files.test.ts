// The event is made here: only the code that a build of Vite puts around an import
// fires the real one, which an end-to-end test has.
import { expect, it, vi } from "vitest";
import { watchMissingFiles } from "./missing-files.ts";

it("tells of an import that failed, and leaves it to reject (ERR-14)", () => {
  const target = new EventTarget();
  const onMissing = vi.fn();
  watchMissingFiles(onMissing, target);
  const event = new Event("vite:preloadError", { cancelable: true });

  target.dispatchEvent(event);

  expect(onMissing).toHaveBeenCalledTimes(1);
  // Otherwise Vite would let the import resolve with undefined.
  expect(event.defaultPrevented).toBe(false);
});
