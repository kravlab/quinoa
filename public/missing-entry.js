// Reloads the page once when the script that starts the app, or a file that it
// imports, cannot be loaded (BUILD-15). That happens to a tab that opens while a new
// version takes over: its index.html is still the old one, whose files are gone.
//
// A file of its own, as none of the app runs then. Not part of the bundle, so that
// its path is the same in every version and it is never gone itself. index.html loads
// it before the module, whose failure it must not miss.
/* global HTMLScriptElement, addEventListener, location, sessionStorage */
(() => {
  // Shared with src/platform/session-reload-memory.ts, which forgets both once the
  // app has started well.
  const KEY = "quinoa.reload-causes";
  const CAUSE = "missing-file";

  /** Notes the reload. False when it has been tried, or cannot be remembered. */
  const note = () => {
    try {
      const causes = sessionStorage.getItem(KEY)?.split(" ") ?? [];
      if (causes.includes(CAUSE)) return false;
      sessionStorage.setItem(KEY, [...causes, CAUSE].join(" "));
      return true;
    } catch {
      return false;
    }
  };

  // The event of an element does not bubble, so it is caught on its way down.
  addEventListener(
    "error",
    ({ target }) => {
      const entry =
        target instanceof HTMLScriptElement && target.type === "module";
      if (entry && note()) location.reload();
    },
    true,
  );
})();
