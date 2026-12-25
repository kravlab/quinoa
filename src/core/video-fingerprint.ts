// The Video fingerprint (OPEN-8): what tells one video from another, and under
// which its Video state is kept (SEAM-8).
import type { PickedFile } from "./file-access.ts";
import type { Hasher } from "./hasher.ts";

/** One version of the fingerprint. */
export interface FingerprintRule {
  readonly version: string;
  /** The whole key of `file`; rejects as reading or hashing it does. */
  compute(file: PickedFile, hasher: Hasher): Promise<string>;
}

/** A digest in lower-case hexadecimal. */
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** How much of each end of a large file rule v1 reads. */
const END = 65_536;

/**
 * What rule v1 hashes: all of a file of up to two ends, else its first and its
 * last end, so that the time does not grow with the file (SEAM-8).
 */
async function sample(file: PickedFile): Promise<Uint8Array> {
  if (file.size <= 2 * END) return file.read(0, file.size);
  const [head, tail] = await Promise.all([
    file.read(0, END),
    // A subtraction of numbers, exact for any size a file can have (OPEN-9).
    file.read(file.size - END, END),
  ]);
  const both = new Uint8Array(head.length + tail.length);
  both.set(head);
  both.set(tail, head.length);
  return both;
}

/** Rule v1: the size and the SHA-256 of the sample. */
const v1: FingerprintRule = {
  version: "v1",
  async compute(file, hasher) {
    const digest = await hasher.digest(await sample(file));
    return `v1:${file.size}:${hex(digest)}`;
  },
};

/** The rules, the newest first: its keys are the current ones (OPEN-11). */
export const FINGERPRINT_RULES: readonly [
  FingerprintRule,
  ...FingerprintRule[],
] = [v1];
