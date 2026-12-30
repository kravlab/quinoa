// How a file gets into a `<video>` element, and why it may not (OPEN-5, OPEN-7).
import type { OpenFailureReason } from "../core/codes.ts";
import { VideoOpenError } from "../core/player-engine.ts";
import type { LocalFile } from "./local-file.ts";

/**
 * Why the element could not load `file`. It gives the same error for a file that
 * is gone as for a wrong format, so reading the file itself has to tell.
 */
async function whyNotLoaded(file: LocalFile): Promise<OpenFailureReason> {
  try {
    await file.read(0, 1);
    return "unsupported";
  } catch {
    return "unreadable";
  }
}

/** Takes the file out of `video`, if there is one, and lets go of it. */
export function unload(video: HTMLVideoElement): void {
  const { src } = video;
  if (src === "") return;
  video.removeAttribute("src");
  // Without this the element would keep what it has loaded.
  video.load();
  URL.revokeObjectURL(src);
}

/**
 * Makes `video` load `file` and resolves when the metadata of a picture it can
 * show is there. Rejects as `PlayerEngine.open` does, with nothing left in `video`.
 */
export async function loadMetadata(
  video: HTMLVideoElement,
  file: LocalFile,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  // Fires when loading has ended either way, which removes the listeners.
  const ended = new AbortController();
  const whileLoading = { signal: ended.signal };
  try {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(signal.reason),
        whileLoading,
      );
      video.addEventListener(
        "loadedmetadata",
        () => {
          // Without a size there is no picture: a browser that cannot decode it
          // still loads the file for its sound (OPEN-17).
          if (video.videoWidth > 0) resolve();
          else reject(new VideoOpenError("unsupported"));
        },
        whileLoading,
      );
      video.addEventListener(
        "error",
        () => {
          const cause = video.error;
          void whyNotLoaded(file).then((reason) =>
            reject(new VideoOpenError(reason, { cause })),
          );
        },
        whileLoading,
      );
      video.src = URL.createObjectURL(file.file);
    });
  } catch (cause) {
    unload(video);
    throw cause;
  } finally {
    ended.abort();
  }
}
