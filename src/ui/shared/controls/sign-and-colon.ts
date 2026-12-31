// Whether a UI has buttons for the sign and the colon beside the field of a
// typed Subtitle offset (PLAY-13). A Svelte context, so that only the root
// component and the item of the offset know of it.
import { getContext, setContext } from "svelte";

/** The key of the context, which only this module knows. */
const SIGN_AND_COLON = Symbol("sign and colon");

/**
 * Says that the UI has these buttons. To be called while its root component
 * starts.
 */
export function offerSignAndColon(): void {
  setContext(SIGN_AND_COLON, true);
}

/**
 * Whether the UI has these buttons; false where none has said so. To be called
 * while a component starts.
 */
export function hasSignAndColon(): boolean {
  return getContext<true | undefined>(SIGN_AND_COLON) ?? false;
}
