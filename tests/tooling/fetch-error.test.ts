// The reason that the scripts print for a request of `fetch` that failed.
import { describe, expect, it } from "vitest";

import { fetchErrorReason } from "../../scripts/fetch-error.ts";

describe("fetchErrorReason", () => {
  it("gives the message of the cause, which fetch hides", () => {
    const cause = new Error("connect ECONNREFUSED 192.0.2.1:443");

    expect(fetchErrorReason(new TypeError("fetch failed", { cause }))).toBe(
      "connect ECONNREFUSED 192.0.2.1:443",
    );
  });

  it("gives the message of the error itself when it has no cause", () => {
    expect(fetchErrorReason(new Error("timed out"))).toBe("timed out");
  });

  it("gives the code of a cause whose message is empty", () => {
    // The host has several addresses, and none of them accepts a connection.
    const cause = Object.assign(new AggregateError([]), {
      code: "ECONNREFUSED",
    });

    expect(fetchErrorReason(new TypeError("fetch failed", { cause }))).toBe(
      "ECONNREFUSED",
    );
  });

  it.each([
    ["reset", "reset"],
    [undefined, "undefined"],
  ])("gives %s itself when it is not an error", (thrown, reason) => {
    expect(fetchErrorReason(thrown)).toBe(reason);
  });
});
