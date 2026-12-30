// Why a request of `fetch` failed, for the scripts that print it.

/**
 * The reason of the `error` that a request rejected with. `fetch` says only
 * "fetch failed"; its cause names what did.
 */
export function fetchErrorReason(error: unknown): string {
  const reason = error instanceof Error ? (error.cause ?? error) : error;
  if (!(reason instanceof Error)) return String(reason);
  const { message, code }: NodeJS.ErrnoException = reason;
  // Node leaves the message empty when every address of a host failed.
  return message || String(code);
}
