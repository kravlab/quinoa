// The AppInstaller of platform in Chrome. The events are made here: Chrome fires
// the real ones only in a persistent profile, which an end-to-end test has.
import { describe, expect, it } from "vitest";
import { describeAppInstallerContract } from "../core/app-installer.contract.ts";
import { createAppInstaller } from "./browser-app-installer.ts";

/** A browser that makes offers to install the app. */
function browser() {
  let prompts = 0;
  let refusal: { readonly cause: unknown } | null = null;
  return {
    /** How often the user was asked. */
    prompts: () => prompts,
    /** Makes every later question fail with `cause`. */
    refuse: (cause: unknown) => void (refusal = { cause }),
    /** Makes an offer and returns its event. */
    offer(): Event {
      const event = Object.assign(
        new Event("beforeinstallprompt", { cancelable: true }),
        {
          async prompt() {
            if (refusal) throw refusal.cause;
            prompts += 1;
            return { outcome: "dismissed" };
          },
        },
      );
      window.dispatchEvent(event);
      return event;
    },
  };
}

describe("createAppInstaller", () => {
  it("keeps the browser from showing its own install prompt (BUILD-19)", () => {
    createAppInstaller();

    expect(browser().offer().defaultPrevented).toBe(true);
  });
});

describeAppInstallerContract("createAppInstaller", () => {
  const { offer, refuse, prompts } = browser();
  return {
    appInstaller: createAppInstaller(),
    offer: () => void offer(),
    refuse,
    install: () => void window.dispatchEvent(new Event("appinstalled")),
    prompts,
  };
});
