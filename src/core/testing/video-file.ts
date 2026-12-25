// The video files that tests name without caring for their content.
import { FakePickedFile } from "./fake-picked-file.ts";
import { srtBytes } from "./srt-file.ts";

/**
 * A picked file whose bytes are its name in UTF-8: files of different names are
 * different videos, as empty ones would share one Video fingerprint.
 */
export const namedFile = (name: string) =>
  new FakePickedFile(name, srtBytes(name));
