// What a test in the page tells `failing-files.ts`. In a file of its own, as the
// page cannot import what only a Worker can run.

/**
 * How the files fail: "read", "write" and "truncate" have the browser refuse to do
 * that with them, which SQLite or its pool deals with, and "trap" ends SQLite in
 * the middle of a call, as a bug in it does.
 */
export type FileFailure = "read" | "write" | "truncate" | "trap";
