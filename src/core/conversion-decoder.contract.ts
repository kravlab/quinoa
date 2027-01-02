// What every ConversionDecoder must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it, onTestFinished } from "vitest";
import {
  DecoderDownloadError,
  type ConversionDecoder,
  type DecoderState,
} from "./conversion-decoder.ts";
import { read } from "./observable.ts";

/** A device that can convert and on which nothing has been downloaded yet. */
export interface ConversionDecoderHarness {
  readonly decoder: ConversionDecoder;
  /** Another instance on the same device, as a later visit of the app makes one. */
  another(): ConversionDecoder;
  /** Makes every later download fail, until `mendDownloads`. */
  breakDownloads(): void;
  /** Lets downloads work again. */
  mendDownloads(): void;
  /** Frees what the harness holds; called after every test. */
  dispose?(): void | Promise<void>;
}

/** The state once the device has been looked at. */
function known(decoder: ConversionDecoder): Promise<DecoderState> {
  return new Promise((resolve) => {
    // The first call may come at once, before there is anything to unsubscribe.
    let done = false;
    let subscribed = false;
    const unsubscribe = decoder.state.subscribe((state) => {
      if (done || state === "checking") return;
      done = true;
      if (subscribed) unsubscribe();
      resolve(state);
    });
    subscribed = true;
    if (done) unsubscribe();
  });
}

/** The states the decoder has from now on, the one it has now first. */
function follow(decoder: ConversionDecoder): DecoderState[] {
  const states: DecoderState[] = [];
  onTestFinished(decoder.state.subscribe((state) => states.push(state)));
  return states;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeConversionDecoderContract(
  name: string,
  setup: () => ConversionDecoderHarness | Promise<ConversionDecoderHarness>,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = async () => {
    const harness = await setup();
    onTestFinished(async () => harness.dispose?.());
    return harness;
  };

  describe(`${name} as ConversionDecoder`, () => {
    it("is absent on a device where nothing was downloaded", async () => {
      const { decoder } = await start();

      await expect(known(decoder)).resolves.toBe("absent");
    });

    it("is present once downloaded, and downloading until then", async () => {
      const { decoder } = await start();
      await known(decoder);
      const states = follow(decoder);

      await decoder.download();

      expect(states).toEqual(["absent", "downloading", "present"]);
    });

    it("does nothing when it is present already", async () => {
      const { decoder } = await start();
      await decoder.download();
      const states = follow(decoder);

      await decoder.download();

      expect(states).toEqual(["present"]);
    });

    it("lets a second call join the download under way", async () => {
      const { decoder } = await start();
      await known(decoder);
      const states = follow(decoder);
      const first = decoder.download();

      await decoder.download();

      expect(read(decoder.state)).toBe("present");
      await first;
      expect(states).toEqual(["absent", "downloading", "present"]);
    });

    it("rejects a download that fails, with its cause, and is absent", async () => {
      const { decoder, breakDownloads } = await start();
      await known(decoder);
      breakDownloads();
      const states = follow(decoder);

      const downloading = decoder.download();

      const error: unknown = await downloading.catch((cause: unknown) => cause);
      expect(error).toBeInstanceOf(DecoderDownloadError);
      expect(error).toHaveProperty("cause", expect.anything());
      expect(states).toEqual(["absent", "downloading", "absent"]);
    });

    it("is absent once removed, and can be downloaded again", async () => {
      const { decoder } = await start();
      await decoder.download();
      const states = follow(decoder);

      await decoder.remove();
      expect(states).toEqual(["present", "absent"]);

      await decoder.download();
      expect(read(decoder.state)).toBe("present");
    });

    it("is found by a later instance until it is removed", async () => {
      const { decoder, another } = await start();
      await decoder.download();

      await expect(known(another())).resolves.toBe("present");

      await decoder.remove();
      await expect(known(another())).resolves.toBe("absent");
    });
  });
}
