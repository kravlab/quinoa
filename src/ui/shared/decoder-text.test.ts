// What the user reads about the decoder of old video formats where a code or an
// action of one says it (ADR 0005, ERR-16).
import { describe, expect, it } from "vitest";

import { t } from "./messages.ts";
import { reportText } from "./report-text.ts";

describe("reportText about the decoder of old formats", () => {
  it("says that a video needs the decoder, and what the download costs", () => {
    expect(
      reportText({ code: "open.needs-decoder", params: { file: "a.avi" } }),
    ).toBe(
      "“a.avi” cannot be opened without the decoder for old formats. Download it (about 2\u00a0MB).",
    );
  });

  it("says that a video is silent for want of the decoder", () => {
    expect(
      reportText({
        code: "play.sound-needs-decoder",
        params: { file: "a.mkv" },
      }),
    ).toBe(
      "“a.mkv” plays without sound: its sound needs the decoder for old formats. Download it (about 2\u00a0MB).",
    );
  });

  it("says that the decoder did not arrive, and what to do", () => {
    expect(reportText({ code: "app.decoder-not-downloaded", params: {} })).toBe(
      "The decoder for old formats could not be downloaded. Check your internet connection and try again.",
    );
  });
});

describe("the buttons of the actions about the decoder", () => {
  it.each([
    "command.app.download-decoder",
    "command.app.download-decoder-and-open",
  ] as const)("is called Download: %s", (key) => {
    expect(t(key)).toBe("Download");
  });
});
