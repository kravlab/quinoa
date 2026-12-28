// What a test in the page tells `late-errors.ts`. In a file of its own, as the page
// cannot import what only a Worker can run.

/** What goes uncaught: a bug in our code, or a trap of SQLite. */
export type LateError = "bug" | "trap";
