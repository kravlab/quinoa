// IdGenerator of core on the randomness of the browser.
import type { IdGenerator } from "../core/id-generator.ts";

/** One is enough for the app: it holds no state of its own. */
export function createIdGenerator(): IdGenerator {
  return { newId: () => crypto.randomUUID() };
}
