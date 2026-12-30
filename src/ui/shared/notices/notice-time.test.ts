// The time that a Notice is shown (ERR-6).
import { describe, expect, it, vi } from "vitest";

import type { Notice } from "../../../core/notices.ts";
import { useFakeTime } from "../testing/hiding-panel.ts";
import { runNoticeTime } from "./notice-time.ts";

useFakeTime();

describe("the time of a Notice", () => {
  it("goes on from where it was stopped, whoever runs it then", () => {
    const warning: Notice = {
      id: 0,
      code: "open.files-ignored",
      params: { names: ["notes.txt"] },
    };
    const first = vi.fn();
    const stop = runNoticeTime(warning, first);
    vi.advanceTimersByTime(4_000);
    stop?.();
    vi.advanceTimersByTime(60_000);

    const second = vi.fn();
    runNoticeTime(warning, second);
    vi.advanceTimersByTime(1_999);
    expect(second).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it.each<Notice>([
    { id: 0, code: "build.new-version", params: { videoOpen: false } },
    { id: 0, code: "build.close-other-windows", params: {} },
  ])("has no end for the warning $code (ERR-20)", (warning) => {
    const onend = vi.fn();

    runNoticeTime(warning, onend);
    vi.advanceTimersByTime(60 * 60_000);

    expect(onend).not.toHaveBeenCalled();
  });

  it("has no end for an error", () => {
    const error: Notice = { id: 0, code: "app.unexpected-error", params: {} };
    const onend = vi.fn();

    runNoticeTime(error, onend);
    vi.advanceTimersByTime(60 * 60_000);

    expect(onend).not.toHaveBeenCalled();
  });
});
