// The decoder of old video formats on the real Cache API of Chrome (ADR 0005),
// with the files of the decoder itself.
import {
  describe,
  expect,
  it,
  onTestFinished,
  vi,
  type MockInstance,
} from "vitest";

import { describeConversionDecoderContract } from "../core/conversion-decoder.contract.ts";
import type { DecoderState } from "../core/conversion-decoder.ts";
import type { Observable } from "../core/observable.ts";
import { createConversionDecoder } from "./decoder-store.ts";
import { DECODER_FILES } from "./worker/decoder-files.ts";

/** The addresses that the cache keeps for the files of this version. */
const CURRENT = DECODER_FILES.map(
  (file) => new URL(file, location.href).href,
).sort();

/** A file of a version before this one. */
const EARLIER = new URL("/assets/decoder-before.wasm", location.href).href;

/** The name of a cache of its own for one test, which ends with the test. */
function ownCache(): string {
  const name = `quinoa test: ${crypto.randomUUID()}`;
  onTestFinished(async () => void (await caches.delete(name)));
  return name;
}

/** The addresses that the cache holds now. */
async function stored(cacheName: string): Promise<string[]> {
  const cache = await caches.open(cacheName);
  return (await cache.keys()).map(({ url }) => url).sort();
}

/** Puts a file of each of `urls` into the cache, as an earlier visit did. */
async function seed(cacheName: string, urls: string[]): Promise<void> {
  const cache = await caches.open(cacheName);
  for (const url of urls) await cache.put(url, new Response("kept"));
}

/** Every state of a decoder from now on, the one it has now first. */
function follow(decoder: { state: Observable<DecoderState> }): DecoderState[] {
  const states: DecoderState[] = [];
  onTestFinished(decoder.state.subscribe((state) => states.push(state)));
  return states;
}

describeConversionDecoderContract("the decoder in the Cache API", () => {
  const cacheName = `quinoa test: ${crypto.randomUUID()}`;
  let broken: MockInstance | undefined;
  /** Lets the one call that downloads work again. */
  const mendDownloads = () => broken?.mockRestore();
  return {
    decoder: createConversionDecoder({ cacheName }),
    another: () => createConversionDecoder({ cacheName }),
    breakDownloads: () => {
      // As Chrome rejects it on a device that is offline.
      broken = vi
        .spyOn(Cache.prototype, "addAll")
        .mockRejectedValue(new TypeError("Failed to fetch"));
    },
    mendDownloads,
    dispose: async () => {
      mendDownloads();
      await caches.delete(cacheName);
    },
  };
});

describe("the decoder in the Cache API, after an update of the app", () => {
  it("downloads the current files by itself in the place of earlier ones", async () => {
    const cacheName = ownCache();
    // One of the three is the same in both versions.
    await seed(cacheName, [CURRENT[0]!, EARLIER]);

    const states = follow(createConversionDecoder({ cacheName }));

    await expect.poll(() => states.at(-1)).toBe("present");
    expect(states).toEqual(["checking", "downloading", "present"]);
    await expect(stored(cacheName)).resolves.toEqual(CURRENT);
  });

  it("is absent and keeps the earlier files when that download fails", async () => {
    const cacheName = ownCache();
    await seed(cacheName, [EARLIER]);
    const failing = vi
      .spyOn(Cache.prototype, "addAll")
      .mockRejectedValue(new TypeError("Failed to fetch"));
    onTestFinished(() => failing.mockRestore());
    const logged = vi.spyOn(console, "error");
    onTestFinished(() => logged.mockRestore());

    const states = follow(createConversionDecoder({ cacheName }));

    await expect.poll(() => states.at(-1)).toBe("absent");
    expect(states).toEqual(["checking", "downloading", "absent"]);
    // The next start finds them and tries again.
    await expect(stored(cacheName)).resolves.toEqual([EARLIER]);
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("the decoder in the Cache API, when a download or the cache fails", () => {
  it("stores none of the files when one of them cannot be had", async () => {
    const cacheName = ownCache();
    // No server listens there.
    const files = [DECODER_FILES[0]!, "http://localhost:1/decoder.wasm"];
    const decoder = createConversionDecoder({ cacheName, files });

    await expect(decoder.download()).rejects.toThrow("could not be downloaded");

    await expect(stored(cacheName)).resolves.toEqual([]);
  });

  // As when the user blocks the data of sites.
  it("is absent when the browser refuses the cache", async () => {
    const refusing = vi
      .spyOn(CacheStorage.prototype, "open")
      .mockRejectedValue(new DOMException("Denied", "SecurityError"));
    onTestFinished(() => refusing.mockRestore());

    const states = follow(createConversionDecoder({ cacheName: ownCache() }));

    await expect.poll(() => states.at(-1)).toBe("absent");
  });
});

describe("the decoder in the Cache API, in two tabs at once", () => {
  /** Two tabs on one device, each of which has looked at it and found nothing. */
  async function twoTabs() {
    const cacheName = ownCache();
    const first = createConversionDecoder({ cacheName });
    const second = createConversionDecoder({ cacheName });
    const states = [follow(first), follow(second)];
    await expect
      .poll(() => states.map((seen) => seen.at(-1)))
      .toEqual(["absent", "absent"]);
    return { cacheName, first, second, states };
  }

  it("downloads once when both ask for it", async () => {
    const { cacheName, first, second } = await twoTabs();
    const downloads = vi.spyOn(Cache.prototype, "addAll");
    onTestFinished(() => downloads.mockRestore());

    await Promise.all([first.download(), second.download()]);

    expect(downloads).toHaveBeenCalledOnce();
    await expect(stored(cacheName)).resolves.toEqual(CURRENT);
  });

  it("removes in one only after the download of the other has ended", async () => {
    const { cacheName, first, second, states } = await twoTabs();

    const downloading = first.download();
    await second.remove();

    expect(states[0]!.at(-1)).toBe("present");
    await downloading;
    await expect(stored(cacheName)).resolves.toEqual([]);
  });
});

describe("the decoder in the Cache API, on a device that cannot convert", () => {
  it.each(["MediaSource", "Worker", "WebAssembly", "caches"])(
    "is unavailable without %s",
    async (api) => {
      vi.stubGlobal(api, undefined);
      onTestFinished(() => void vi.unstubAllGlobals());

      const decoder = createConversionDecoder();
      const states = follow(decoder);

      await expect(decoder.download()).rejects.toThrow();
      await decoder.remove();
      expect(states).toEqual(["unavailable"]);
    },
  );

  // A Conversion that only repackages needs no encoder (D9).
  it("is not unavailable for want of a video encoder", async () => {
    vi.stubGlobal("VideoEncoder", undefined);
    onTestFinished(() => void vi.unstubAllGlobals());

    const states = follow(createConversionDecoder({ cacheName: ownCache() }));

    await expect.poll(() => states.at(-1)).toBe("absent");
  });
});
