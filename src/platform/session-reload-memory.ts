// ReloadMemory of core on sessionStorage, which a tab keeps over its reloads and
// shares with no other tab (BUILD-15).
import type { ReloadMemory } from "../core/reload-memory.ts";

/**
 * Where the causes are, with a space between them. public/missing-entry.js, which runs
 * without the app, writes there too.
 */
const KEY = "quinoa.reload-causes";

/**
 * One is enough for the page: what it knows is in the browser. Every use can
 * throw, even naming `sessionStorage`, when the user blocks the data of sites.
 */
export function createReloadMemory(): ReloadMemory {
  return {
    note(cause) {
      try {
        const causes = sessionStorage.getItem(KEY)?.split(" ") ?? [];
        if (causes.includes(cause)) return false;
        sessionStorage.setItem(KEY, [...causes, cause].join(" "));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        // Then nothing was ever noted.
      }
    },
  };
}
