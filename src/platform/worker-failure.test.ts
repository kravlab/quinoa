// What the side that started a Worker learns when it fails.
import { afterEach, describe, expect, it } from "vitest";
import { onWorkerFailure } from "./worker/conversion/worker-failure.ts";

describe("onWorkerFailure", () => {
  const url = URL.createObjectURL(new Blob([""], { type: "text/javascript" }));
  let worker: Worker;

  afterEach(() => worker.terminate());

  /** What is told of `event` on a Worker, and whether the event was ended there. */
  function tell(event: Event) {
    const errors: Error[] = [];
    worker = new Worker(url);
    onWorkerFailure(worker, "A test Worker", (error) => errors.push(error));
    worker.dispatchEvent(event);
    return {
      messages: errors.map(({ message }) => message),
      ended: event.defaultPrevented,
    };
  }

  it("tells the message of the error, and ends the event", () => {
    const event = new ErrorEvent("error", {
      message: "It broke.",
      cancelable: true,
    });

    expect(tell(event)).toEqual({
      messages: ["A test Worker failed. It broke."],
      ended: true,
    });
  });

  // A script that does not load gives an event without a message.
  it("says that the script did not load when the event has no message", () => {
    const event = new Event("error", { cancelable: true });

    expect(tell(event).messages).toEqual([
      "A test Worker failed. Its script did not load.",
    ]);
  });
});
