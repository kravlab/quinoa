// The installation seam of BUILD-19 and BUILD-20: how the app gets onto the device.
import type { Observable } from "./observable.ts";

/** The installation of the app, as far as the browser offers it. */
export interface AppInstaller {
  /**
   * Whether the browser has made an offer to install the app that is still good:
   * it can be used once, and it ends when the app is installed in any way. The
   * browser may make another one later.
   */
  readonly available: Observable<boolean>;
  /**
   * Uses the offer: the browser asks the user whether to install the app. Resolves
   * once the user has answered, whatever the answer; does nothing without an offer.
   * A browser allows it only during a user gesture, so it is called in the handler
   * of one, with nothing awaited before, and it rejects when the browser refuses.
   */
  prompt(): Promise<void>;
  /**
   * Calls `listener` each time the app has been installed, also when the user did
   * it without the app; returns the function that ends it.
   */
  onInstalled(listener: () => void): () => void;
}
