// Turns the codes of core into text (ARCH-8), the same in every place that shows
// one.
import type { Report } from "../../core/codes.ts";
import type { ImportFailedReport } from "../../core/dictionaries/dictionary-list.ts";
import { audioTrackText } from "./audio-track-text.ts";
import { t } from "./messages.ts";

/** A megabyte as disks and file managers count it, not a mebibyte. */
const BYTES_PER_MB = 1_000_000;

/**
 * What the row of a dictionary says about its failed import (DICT-8): shorter
 * than the Notice, since the name stands beside it.
 */
export const importFailedText = ({ params }: ImportFailedReport): string =>
  t(`dictionaries.import-failed.${params.reason}`);

/** What the user reads about `report` (ERR-16). */
export function reportText({ code, params }: Report): string {
  // No default, so that the type check rejects a code without a text.
  switch (code) {
    case "open.no-single-video":
    case "app.unexpected-error":
    case "app.decoder-not-downloaded":
    case "dict.not-readable":
    case "dict.damaged":
    case "dict.unavailable":
    case "store.not-persisted":
    case "store.settings-not-saved":
    case "build.close-other-windows":
      return t(`code.${code}`);
    case "open.files-ignored": {
      const { names } = params;
      return t(`code.${code}.${names.length === 1 ? "one" : "several"}`, {
        names: names.join(t("list.separator")),
      });
    }
    case "open.video-cannot-open":
      return t(`code.${code}.${params.reason}`, { file: params.file });
    case "open.needs-decoder":
    case "open.state-unavailable":
    case "play.failed":
    case "play.sound-needs-decoder":
    case "sub.file-not-readable":
    case "sub.format-not-recognized":
    case "sub.too-large":
      return t(`code.${code}`, { file: params.file });
    case "play.audio-track-failed":
      return t(`code.${code}`, { track: audioTrackText(params) });
    // The same file can be in both tracks, so these name the track too.
    case "sub.unparsable":
    case "sub.wrong-encoding":
      return t(`code.${code}`, {
        file: params.file,
        track: String(params.track),
      });
    case "sub.partly-skipped": {
      const { file, count, firstLine } = params;
      const track = String(params.track);
      const line = String(firstLine);
      return count === 1
        ? t(`code.${code}.one`, { file, track, line })
        : t(`code.${code}.several`, {
            file,
            track,
            line,
            count: String(count),
          });
    }
    case "dict.not-enough-space":
      // Rounded apart, or a refusal could show two equal numbers.
      return t(`code.${code}`, {
        needed: String(Math.ceil(params.neededBytes / BYTES_PER_MB)),
        free: String(Math.floor(params.freeBytes / BYTES_PER_MB)),
      });
    case "dict.import-failed":
      return t(`code.${code}.${params.reason}`, { name: params.name });
    case "dict.hunspell-unusable":
      return t(`code.${code}.${params.reason}`, { name: params.name });
    case "store.state-not-saved":
      return t(`code.${code}.${params.reason}`);
    case "build.new-version":
      return t(`code.${code}.${params.videoOpen ? "video-open" : "no-video"}`);
    case "build.version":
      return t(`code.${code}`, { version: params.version });
  }
}
