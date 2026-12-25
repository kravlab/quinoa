// The randomness seam of ARCH-19, of which core needs only new ids.

/** Names new things. */
export interface IdGenerator {
  /** A UUID of version 4 in lower case, which no earlier call has given. */
  newId(): string;
}
