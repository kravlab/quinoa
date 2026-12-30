// The hashing seam of ARCH-19.

/** Digests bytes, for the Video fingerprint (OPEN-9). */
export interface Hasher {
  /**
   * The SHA-256 of `bytes`, 32 bytes of it. It takes exactly what the array
   * shows, also when that is a part of a larger buffer, and leaves it as it is.
   */
  digest(bytes: Uint8Array): Promise<Uint8Array>;
}
