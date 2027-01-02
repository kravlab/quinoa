// The seam of ADR 0005: the decoder of old video formats, which the user
// downloads on request and which the device then keeps.
import type { Observable } from "./observable.ts";

/**
 * How the device stands with the decoder: "checking" until it has been looked at,
 * and "unavailable" when this device cannot convert at all.
 */
export type DecoderState =
  "checking" | "unavailable" | "absent" | "downloading" | "present";

/** The decoder could not be downloaded; `cause` is what the platform reported. */
export class DecoderDownloadError extends Error {
  /** `cause` only reaches the log. */
  constructor(cause: unknown) {
    super("The decoder could not be downloaded.", { cause });
    this.name = "DecoderDownloadError";
  }
}

/** The decoder on this device. */
export interface ConversionDecoder {
  readonly state: Observable<DecoderState>;
  /**
   * Downloads the decoder and resolves once it is present; the state is
   * "downloading" until then. It does nothing when the decoder is present.
   * Rejects with a DecoderDownloadError when it fails, and the state is
   * "absent" again by then.
   */
  download(): Promise<void>;
  /**
   * Removes the decoder from the device; the state is "absent" once it resolves.
   * An engine that already uses the decoder goes on.
   */
  remove(): Promise<void>;
}
