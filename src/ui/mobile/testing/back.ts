// The system Back action of the tests about what it closes (UI-12).
import { userEvent } from "vitest/browser";

/**
 * Watches for Back before a test opens anything, so what it opens stands above.
 * Returns whether a Back has come through to here since: none does while
 * anything above is still watched. The first Back through spends the watcher.
 */
export function watchBelow(): () => boolean {
  const watcher = new window.CloseWatcher!();
  let reached = false;
  watcher.onclose = () => (reached = true);
  return () => reached;
}

/**
 * The system Back action, as Android sends it: a close request without a key.
 * Chrome raises it for Esc too, which is kept from the page here, so no key
 * handler can take it first.
 */
export async function systemBack(): Promise<void> {
  /** Keeps the key press from every listener after this one. */
  const keep = (event: Event) => event.stopImmediatePropagation();
  window.addEventListener("keydown", keep, { capture: true });
  try {
    await userEvent.keyboard("{Escape}");
  } finally {
    window.removeEventListener("keydown", keep, { capture: true });
  }
}
