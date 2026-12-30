// The system Back action, which closes what is open on top (UI-12).

/** What the browser gives to watch for a request to close. */
interface CloseWatcher {
  /** Called for a close request, after which the watcher is spent. */
  onclose: (() => void) | null;
  /** Stops watching. */
  destroy(): void;
}

declare global {
  interface Window {
    /** Missing from lib.dom. */
    CloseWatcher?: new () => CloseWatcher;
  }
}

/**
 * Calls `close` for the next system Back action, or for Esc if no key handler
 * takes it. Of several callers, the last one is called first. The caller runs
 * what it gets back when what `close` closes is gone, however it went: a Back
 * would go to it otherwise. A browser without CloseWatcher never calls `close`:
 * Back acts there as the browser defines.
 */
export function closeOnSystemBack(close: () => void): () => void {
  if (!window.CloseWatcher) return () => {};
  const watcher = new window.CloseWatcher();
  watcher.onclose = close;
  return () => watcher.destroy();
}
