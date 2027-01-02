// The Audio tracks of a picked video, read from its header alone (ADR 0004).
import type { PickedFile } from "../file-access.ts";
import { hasExtension } from "../file-names.ts";
import type { AudioHeader, Container } from "./container.ts";
import { NotUnderstood } from "../containers/header-reading.ts";
import { matroska } from "./matroska/matroska.ts";
import { mp4 } from "./mp4/mp4.ts";

export type {
  AudioHeader,
  HeaderAudioTrack,
  Replacement,
} from "./container.ts";

/** The extensions of the files that get a list of Audio tracks. */
const EXTENSIONS = [".mkv", ".webm", ".mp4", ".m4v", ".mov"];

/** The formats that are understood, whatever the file is called. */
const CONTAINERS: readonly Container[] = [matroska, mp4];

/** How many bytes at the start of a file tell its format. */
const START_BYTES = 12;

/**
 * Reads the header of the file, never its sound or picture. Resolves to null for
 * a file of another format and for a header that is not understood; rejects only
 * as `file.read` does.
 */
export async function readAudioHeader(
  file: PickedFile,
): Promise<AudioHeader | null> {
  if (!EXTENSIONS.some((one) => hasExtension(file.name, one))) return null;
  const start = await file.read(0, START_BYTES);
  const container = CONTAINERS.find((one) => one.recognizes(start));
  if (!container) return null;
  try {
    return await container.read(file);
  } catch (error) {
    if (error instanceof NotUnderstood) return null;
    throw error;
  }
}
