// AppInstaller of core on the install events of Chrome (BUILD-19, BUILD-20).
import type { AppInstaller } from "../core/app-installer.ts";
import { createValue } from "../core/observable.ts";

/** The event of an offer, which TypeScript does not know. */
interface BeforeInstallPromptEvent extends Event {
  /** Asks the user, once, and resolves with the answer. */
  prompt(): Promise<unknown>;
}

/**
 * Listens as long as the page lives, so one is enough for the app. The browser may
 * make its offer soon after the start and does not repeat it: create this before
 * anything is awaited.
 */
export function createAppInstaller(): AppInstaller {
  const available = createValue(false);
  /** The offer that can be used; null while there is none. */
  let offer: BeforeInstallPromptEvent | null = null;
  /** Keeps the offer that holds from now on, or none. */
  const use = (next: BeforeInstallPromptEvent | null) => {
    offer = next;
    available.set(next !== null);
  };
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    use(event as BeforeInstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => use(null));

  return {
    available,
    /** Uses the offer up before the user answers, as it is good for one question. */
    async prompt() {
      const used = offer;
      use(null);
      // Nothing is awaited before this: the browser wants the user gesture.
      await used?.prompt();
    },
    /** Listens to the browser itself, so that an install without the app counts. */
    onInstalled(listener) {
      window.addEventListener("appinstalled", listener);
      return () => window.removeEventListener("appinstalled", listener);
    },
  };
}
