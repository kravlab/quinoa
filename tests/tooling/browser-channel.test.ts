// Which Chrome the browser tests run in (QA-5).
import { describe, expect, it } from "vitest";

import { browserChannel } from "../../scripts/browser-channel.ts";

describe("browserChannel", () => {
  it("is branded Chrome when the variable is unset", () => {
    expect(browserChannel({})).toBe("chrome");
  });

  it("is the channel the variable names", () => {
    expect(browserChannel({ QUINOA_BROWSER_CHANNEL: "chromium" })).toBe(
      "chromium",
    );
  });

  // A variable a shell or CI file declares without a value names no browser.
  it("is branded Chrome when the variable is empty", () => {
    expect(browserChannel({ QUINOA_BROWSER_CHANNEL: "" })).toBe("chrome");
  });
});
