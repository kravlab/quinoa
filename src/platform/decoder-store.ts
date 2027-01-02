// ConversionDecoder of core on the Cache API: the files of the decoder in a cache
// of their own, from which the service worker answers (ADR 0005).
import {
  DecoderDownloadError,
  type ConversionDecoder,
  type DecoderState,
} from "../core/conversion-decoder.ts";
import { createValue } from "../core/observable.ts";
import { DECODER_CACHE } from "./decoder-cache.ts";
import { DECODER_FILES } from "./worker/decoder-files.ts";

/** What a test sets apart from the app: the cache and what it is to hold. */
export interface ConversionDecoderOptions {
  readonly cacheName?: string;
  /** The addresses of the files of this version of the decoder. */
  readonly files?: readonly string[];
}

/**
 * Whether this device has what every Conversion needs, and what keeps the decoder.
 * A video encoder is not among them: not every Conversion encodes a picture.
 */
const canConvert = () =>
  typeof MediaSource === "function" &&
  typeof Worker === "function" &&
  typeof WebAssembly === "object" &&
  typeof caches === "object";

/** One is enough for the page. It looks at the device right away. */
export function createConversionDecoder({
  cacheName = DECODER_CACHE,
  files = DECODER_FILES,
}: ConversionDecoderOptions = {}): ConversionDecoder {
  const supported = canConvert();
  const state = createValue<DecoderState>(
    supported ? "checking" : "unavailable",
  );
  const wanted = files.map((file) => new URL(file, location.href).href);
  /** The download under way, which a second call joins; null without one. */
  let downloading: Promise<void> | null = null;

  /** The addresses the cache holds: the only thing that fills it is a download. */
  const held = async (cache: Cache) =>
    (await cache.keys()).map(({ url }) => url);

  /** Whether `urls` name every file of this version. */
  const holdsAll = (urls: string[]) =>
    wanted.every((url) => urls.includes(url));

  /** The files of earlier versions among `urls`. */
  const earlierIn = (urls: string[]) =>
    urls.filter((url) => !wanted.includes(url));

  /**
   * Runs `change` while no other tab and no other call changes the cache, in the
   * order of the calls: a removal cannot cross a download.
   */
  const alone = (change: () => Promise<void>) =>
    navigator.locks.request(cacheName, change);

  /**
   * Downloads all the files into the cache, or none of them, and then drops those
   * of earlier versions: a download that fails leaves them for the next start.
   */
  const fill = async () => {
    state.set("downloading");
    try {
      await alone(async () => {
        const cache = await caches.open(cacheName);
        // Another tab may have downloaded it while this one waited. The browser
        // stores one batch: nothing unless every file arrives.
        if (!holdsAll(await held(cache))) await cache.addAll(wanted);
        const earlier = earlierIn(await held(cache));
        await Promise.all(earlier.map((url) => cache.delete(url)));
      });
    } catch (cause) {
      state.set("absent");
      throw new DecoderDownloadError(cause);
    }
    state.set("present");
  };

  /** Starts a download, or gives the one under way. */
  const startDownload = () => {
    downloading ??= fill().finally(() => (downloading = null));
    return downloading;
  };

  /**
   * Finds out whether the device has the decoder. One of an earlier version is
   * brought up to date without asking, as the user has agreed to have it.
   */
  const look = async () => {
    // A cache that the browser refuses holds nothing, and a download then fails
    // with the reason.
    const urls = await caches
      .open(cacheName)
      .then(held)
      .catch(() => []);
    if (holdsAll(urls)) state.set("present");
    else if (earlierIn(urls).length === 0) state.set("absent");
    // Nobody waits for it, so a failure is told by the state alone.
    else await startDownload().catch(() => {});
  };
  const looked = supported ? look() : Promise.resolve();

  /** As core asks: the state is "downloading" before the return where it can be. */
  const download = (): Promise<void> => {
    switch (state.get()) {
      case "present":
        return Promise.resolve();
      case "absent":
      case "downloading":
        return startDownload();
      case "checking":
        return looked.then(download);
      case "unavailable": {
        const cause = new Error("This device cannot convert videos.");
        return Promise.reject(new DecoderDownloadError(cause));
      }
    }
  };

  return {
    state,
    download,
    async remove() {
      if (!supported) return;
      await looked;
      await alone(async () => {
        await caches.delete(cacheName);
        state.set("absent");
      });
    },
  };
}
