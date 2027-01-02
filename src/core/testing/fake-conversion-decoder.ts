import {
  DecoderDownloadError,
  type ConversionDecoder,
  type DecoderState,
} from "../conversion-decoder.ts";
import { createValue, type Observable, type Value } from "../observable.ts";
import { FakeCallGate } from "./fake-call-gate.ts";

/** Stands in for the decoder of old video formats in unit tests. */
export class FakeConversionDecoder implements ConversionDecoder {
  /** Lets a test hold every later download back, or make it fail. */
  readonly downloads = new FakeCallGate();
  /** The same for every later removal. */
  readonly removals = new FakeCallGate();
  /** What the device keeps, which every instance on it shares. */
  readonly #device: { downloaded: boolean };
  readonly #state: Value<DecoderState>;

  /**
   * On a device of its own with nothing downloaded, or on that of another. A test
   * about another start gives the `state` it begins in.
   */
  constructor({
    onDeviceOf,
    state,
  }: {
    onDeviceOf?: FakeConversionDecoder;
    state?: DecoderState;
  } = {}) {
    this.#device = onDeviceOf
      ? onDeviceOf.#device
      : { downloaded: state === "present" };
    this.#state = createValue(
      state ?? (this.#device.downloaded ? "present" : "absent"),
    );
  }

  /** How the device stands with the decoder. */
  get state(): Observable<DecoderState> {
    return this.#state;
  }

  /** Is "downloading" before it returns, as the app counts on nothing else. */
  async download(): Promise<void> {
    if (this.#state.get() === "present") return;
    this.#state.set("downloading");
    try {
      await this.downloads.pass();
    } catch (cause) {
      this.#state.set("absent");
      throw new DecoderDownloadError(cause);
    }
    this.#device.downloaded = true;
    this.#state.set("present");
  }

  /** Forgets the download. */
  async remove(): Promise<void> {
    await this.removals.pass();
    this.#device.downloaded = false;
    this.#state.set("absent");
  }
}
