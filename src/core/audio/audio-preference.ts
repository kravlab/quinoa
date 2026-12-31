// The Audio preference: what the Audio track the user chose last, in any video,
// was called.

/** The language and the name of that Audio track; at least one of them is there. */
export interface AudioPreference {
  /** In the canonical form of BCP 47; null when the file told none. */
  readonly language: string | null;
  /** Null when the Audio track had none. */
  readonly name: string | null;
}

/** The Audio preference, which outlives every Playback session (STORE-2). */
export interface AudioPreferenceMemory {
  /** Undefined as long as the user has chosen no Audio track. */
  current(): AudioPreference | undefined;
  /**
   * Takes what the Audio track is called that the user has just chosen. One with
   * neither a language nor a name could not be found again, and changes nothing.
   */
  chosen(called: AudioPreference): void;
}
