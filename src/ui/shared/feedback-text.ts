// Turns the feedback of core into text (ARCH-8), the same in both UIs.
import type { Feedback } from "../../core/feedback.ts";
import type { FrameRate } from "../../core/subtitles/frame-rate.ts";
import { audioTrackText } from "./audio-track-text.ts";
import { t } from "./messages.ts";
import { formatOffset } from "./time.ts";

/** What a side of the Frame rate correction is called; null is not set. */
const rateName = (fps: FrameRate | null) => fps ?? t("feedback.not-set");

/** What the user reads about a change just made (SUB-37). */
export function feedbackText({ code, params }: Feedback): string {
  // No default, so that the type check rejects a code without a text.
  switch (code) {
    case "sub.offset-changed":
      return t("feedback.offset", {
        track: String(params.track),
        offset: formatOffset(params.offsetMs),
      });
    case "sub.frame-rate-changed":
      return t("feedback.frame-rate", {
        track: String(params.track),
        source: rateName(params.source),
        target: rateName(params.target),
      });
    case "play.audio-track-changed":
      return audioTrackText(params);
  }
}
