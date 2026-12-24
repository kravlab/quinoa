import type { CharsetDetector } from "../charset-detector.ts";

/**
 * Stands in for the detector of the platform in unit tests. Whatever the bytes,
 * it answers the labels the test gave it.
 */
export class FakeCharsetDetector implements CharsetDetector {
  /** What it answers from now on. */
  labels: readonly string[];

  /** A detector that answers `labels`, none of them unless told. */
  constructor(labels: readonly string[] = []) {
    this.labels = labels;
  }

  /** The labels it holds, without a look at the bytes. */
  detect(): readonly string[] {
    return this.labels;
  }
}
