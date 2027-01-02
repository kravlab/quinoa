// How a file gets into a `<video>` element, and why it may not (OPEN-5, OPEN-7).
import type { OpenFailureReason } from "../core/codes.ts";
import { VideoOpenError } from "../core/player-engine.ts";
import type { LocalFile } from "./local-file.ts";

/**
 * Why the element could not load `file`. It gives the same error for a file that
 * is gone as for a wrong format, so reading the file itself has to tell.
 */
export async function whyNotLoaded(
  file: LocalFile,
): Promise<OpenFailureReason> {
  try {
    await file.read(0, 1);
    return "unsupported";
  } catch {
    return "unreadable";
  }
}

/**
 * Lets `act` start something in `video` and resolves with the next event of `type`,
 * which tells that it is done. Rejects with the error of the element, with what
 * `act` rejects with or with `signal.reason`, whichever comes first.
 */
export async function untilEvent(
  video: HTMLVideoElement,
  type: string,
  signal: AbortSignal,
  act: () => void | Promise<void>,
): Promise<void> {
  signal.throwIfAborted();
  // Fires when the waiting has ended either way, which removes the listeners.
  const ended = new AbortController();
  const whileWaiting = { signal: ended.signal };
  try {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(signal.reason),
        whileWaiting,
      );
      video.addEventListener(type, () => resolve(), whileWaiting);
      video.addEventListener("error", () => reject(video.error), whileWaiting);
      act()?.catch(reject);
    });
  } finally {
    ended.abort();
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
 * Makes `video` load `source`, which is `file` or a copy of it with another header,
 * in the place of what it has loaded, and resolves when the metadata of a picture
 * it can show is there. Rejects as `PlayerEngine.open` does, with nothing left in
 * `video` unless it has been given something newer by then.
 */
export async function loadMetadata(
  video: HTMLVideoElement,
  file: LocalFile,
  source: Blob,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const url = URL.createObjectURL(source);
  try {
    await untilEvent(video, "loadedmetadata", signal, () => {
      const { src: previous } = video;
      video.src = url;
      URL.revokeObjectURL(previous);
    });
    // Without a size there is no picture: a browser that cannot decode it still
    // loads the file for its sound (OPEN-17).
    if (video.videoWidth === 0) throw new VideoOpenError("unsupported");
  } catch (cause) {
    const reason = cause === video.error ? await whyNotLoaded(file) : undefined;
    if (video.src === url) unload(video);
    // It may have fired while the file was read.
    signal.throwIfAborted();
    throw reason ? new VideoOpenError(reason, { cause }) : cause;
  }
}
