// Which picked files the engines of platform take (ARCH-11).
import type { PickedFile } from "../core/file-access.ts";
import { VideoOpenError } from "../core/player-engine.ts";
import { LocalFile } from "./local-file.ts";
import { UnreadableFile } from "./unreadable-file.ts";

/**
 * `file` as the LocalFile that a FileAccess of platform gave. Throws the
 * VideoOpenError of a file that the browser gave no `File` of, or `signal.reason`
 * when the signal has fired.
 */
export function playedFile(file: PickedFile, signal: AbortSignal): LocalFile {
  // There is no File to load.
  if (file instanceof UnreadableFile) {
    signal.throwIfAborted();
    throw new VideoOpenError("unreadable", { cause: file.cause });
  }
  // Only a mistake in wiring the app brings any other PickedFile here.
  if (!(file instanceof LocalFile)) {
    throw new TypeError("The <video> engine plays only a LocalFile.");
  }
  return file;
}
