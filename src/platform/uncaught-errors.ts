// The global handlers of ERR-14: what nothing else caught.

/**
 * What was thrown. An error of a Worker reaches the window without it, so its
 * cause is made of what the event still tells: the text and the place.
 */
function causeOf(event: ErrorEvent): unknown {
  const { error, message, filename, lineno, colno } = event;
  return error ?? new Error(`${message} (${filename}:${lineno}:${colno})`);
}

/**
 * Calls `onError` with the cause of every uncaught error of `target`, for as
 * long as the page lives. The browser still writes each one to its console.
 */
export function watchUncaughtErrors(
  onError: (cause: unknown) => void,
  target: Window = window,
): void {
  // A failed download, of an image for example, does not come here: its event
  // does not bubble up from the element.
  target.addEventListener("error", (event) => onError(causeOf(event)));
  target.addEventListener("unhandledrejection", ({ reason }) =>
    onError(reason),
  );
}
