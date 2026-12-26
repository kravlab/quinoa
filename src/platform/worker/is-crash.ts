/**
 * Whether what was thrown is an abort or a trap of SQLite, which leaves its memory
 * in a state that nothing can be done with any more.
 */
export const isCrash = (thrown: unknown): boolean =>
  thrown instanceof WebAssembly.RuntimeError;
