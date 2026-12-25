// Turns the codes of core into text (ARCH-8), the same in every place that shows
// one.
import type { Report } from "../../core/codes.ts";
import { t } from "./messages.ts";

/** What the user reads about `report` (ERR-16). */
export function reportText({ code, params }: Report): string {
  // No default, so that the type check rejects a code without a text.
  switch (code) {
    case "open.no-single-video":
    case "open.state-unavailable":
    case "app.unexpected-error":
    case "play.failed":
    case "store.settings-not-saved":
      return t(`code.${code}`);
    case "open.files-ignored": {
      const { names } = params;
      return t(`code.${code}.${names.length === 1 ? "one" : "several"}`, {
        names: names.join(t("list.separator")),
      });
    }
    case "open.video-cannot-open":
      return t(`code.${code}.${params.reason}`, { file: params.file });
    case "sub.file-not-readable":
    case "sub.format-not-recognized":
    case "sub.too-large":
      return t(`code.${code}`, { file: params.file });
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
    case "store.state-not-saved":
      return t(`code.${code}.${params.reason}`);
  }
}
