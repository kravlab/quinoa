// The `error` event of a Worker, on the side that started it.

/**
 * Calls `onFailure` when `worker`, which `name` says what it is, fails with an error that
 * nothing inside it caught. The event ends here: whoever is called tells of it, so the
 * window need not.
 */
export function onWorkerFailure(
  worker: Worker,
  name: string,
  onFailure: (error: Error) => void,
): void {
  worker.addEventListener("error", (event) => {
    event.preventDefault();
    // A script that does not load gives an event without a message.
    const message = event.message ?? "Its script did not load.";
    onFailure(new Error(`${name} failed. ${message}`));
  });
}
