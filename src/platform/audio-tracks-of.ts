// The Audio tracks of a picked file, as the `<video>` engine offers them (ADR 0004).
import {
  readAudioHeader,
  type Replacement,
} from "../core/audio/audio-header.ts";
import type { AudioTrack } from "../core/audio/audio-track.ts";
import type { LocalFile } from "./local-file.ts";

/** What the engine knows about the sound of a file. */
export interface AudioTracks {
  /** In the order of the file. */
  readonly list: readonly AudioTrack[];
  /**
   * The number of the one the browser plays from the untouched file; null for
   * none, and when it is not known, as `AudioHeader.heardFirst` tells.
   */
  readonly heardFirst: number | null;
  /**
   * A copy of the file from which the browser plays the Audio track of this number.
   * It consists of slices of the file and a few changed bytes of its header, so it
   * is made without reading the file.
   */
  copyFor(number: number): Blob;
}

/** `file` with some of its bytes replaced; `replacements` as `AudioHeader` has them. */
function changedCopy(file: File, replacements: readonly Replacement[]): Blob {
  const parts: BlobPart[] = [];
  let copied = 0;
  for (const { offset, bytes } of replacements) {
    parts.push(file.slice(copied, offset), new Uint8Array(bytes));
    copied = offset + bytes.length;
  }
  parts.push(file.slice(copied));
  return new Blob(parts, { type: file.type });
}

/**
 * Reads the header of `file` and asks `video` which of the Audio tracks it can
 * decode. Never rejects: a header that cannot be read or is not understood counts
 * as one without Audio tracks, because the video plays all the same.
 */
export async function audioTracksOf(
  file: LocalFile,
  video: HTMLVideoElement,
): Promise<AudioTracks> {
  const header = await readAudioHeader(file).catch(() => null);
  if (!header) return { list: [], heardFirst: null, copyFor: () => file.file };
  const list = header.tracks.map(({ mimeType, ...track }) => ({
    ...track,
    playable: mimeType !== null && video.canPlayType(mimeType) !== "",
  }));
  const playable = list.filter((track) => track.playable);
  return {
    list,
    heardFirst: header.heardFirst(
      new Set(playable.map(({ number }) => number)),
    ),
    copyFor: (number) => changedCopy(file.file, header.replacementsFor(number)),
  };
}
