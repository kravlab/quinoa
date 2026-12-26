// The one place that asks TextDecoder whether it takes a label, for the page and
// the dictionary Worker alike.

/** A decoder of the encoding of the label, or null for a label it does not take. */
export function textDecoderOf(label: string): TextDecoder | null {
  try {
    return new TextDecoder(label);
  } catch (cause) {
    // What TextDecoder throws for a label it does not take.
    if (cause instanceof RangeError) return null;
    throw cause;
  }
}
