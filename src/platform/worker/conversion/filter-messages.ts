// What the conversion Worker and a filter Worker tell each other.
import type { ErrorData } from "../error-data.ts";
import type { OutputShape, PictureCopy } from "./picture-copies.ts";

/** A picture that is ready for the encoder; `time` in seconds. */
export interface FilteredPicture {
  readonly frame: VideoFrame;
  readonly time: number;
}

/** What a filter Worker is told. Each message gets exactly one answer, in order. */
export type FilterRequest =
  /** Starts a run that gives pictures of `shape`; those before it come to nothing. */
  | {
      readonly type: "start";
      readonly run: number;
      readonly shape: OutputShape;
    }
  | {
      readonly type: "picture";
      readonly run: number;
      readonly time: number;
      readonly picture: PictureCopy;
    }
  /** Asks for what the filter still holds. */
  | { readonly type: "finish"; readonly run: number };

/** The answer to one message. */
export interface FilterAnswer {
  readonly pictures: readonly FilteredPicture[];
  /** The buffer of the picture that came, for the next one. */
  readonly buffer: ArrayBuffer | null;
  /** Why the Worker is of no use any more; null while it is. */
  readonly error: ErrorData | null;
}
