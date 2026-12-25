// Hasher of core on the Web Crypto API.
import type { Hasher } from "../core/hasher.ts";

/** One is enough for the app: it holds no state of its own. */
export function createHasher(): Hasher {
  return {
    async digest(bytes) {
      // A copy, because the browser takes no view of a buffer that is shared
      // between threads, which the type of `bytes` allows.
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new Uint8Array(bytes),
      );
      return new Uint8Array(digest);
    },
  };
}
