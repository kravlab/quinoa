// What every AppInstaller must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it } from "vitest";
import type { AppInstaller } from "./app-installer.ts";
import { read } from "./observable.ts";

/** An AppInstaller in a browser that has offered nothing yet. */
export interface AppInstallerHarness {
  readonly appInstaller: AppInstaller;
  /** Has the browser offer to install the app. */
  offer(): void;
  /** Has it refuse with `cause` to ask the user from now on. */
  refuse(cause: unknown): void;
  /** Installs the app as the user can without it: from the menu of the browser. */
  install(): void;
  /** How often the browser has asked the user whether to install the app. */
  prompts(): number;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeAppInstallerContract(
  name: string,
  setup: () => AppInstallerHarness,
): void {
  describe(`${name} as AppInstaller`, () => {
    it("is available from the offer of the browser on", () => {
      const { appInstaller, offer } = setup();
      expect(read(appInstaller.available)).toBe(false);

      offer();

      expect(read(appInstaller.available)).toBe(true);
    });

    // A browser wants the gesture, which is over after the first await.
    it("asks the user before prompt() returns, and has no offer then", async () => {
      const { appInstaller, offer, prompts } = setup();
      offer();

      const answered = appInstaller.prompt();

      expect(prompts()).toBe(1);
      expect(read(appInstaller.available)).toBe(false);
      await answered;
    });

    it("uses each offer once, and does nothing without one", async () => {
      const { appInstaller, offer, prompts } = setup();
      await appInstaller.prompt();
      expect(prompts()).toBe(0);

      offer();
      await appInstaller.prompt();
      await appInstaller.prompt();
      expect(prompts()).toBe(1);

      offer();
      expect(read(appInstaller.available)).toBe(true);
      await appInstaller.prompt();
      expect(prompts()).toBe(2);
    });

    it("has no offer any more once the app is installed", () => {
      const { appInstaller, offer, install } = setup();
      offer();

      install();

      expect(read(appInstaller.available)).toBe(false);
    });

    it("tells its listeners of each installation until they end it", () => {
      const { appInstaller, install } = setup();
      const told: string[] = [];
      const end = appInstaller.onInstalled(() => told.push("one"));
      appInstaller.onInstalled(() => told.push("two"));
      expect(told).toEqual([]);

      install();
      expect(told).toEqual(["one", "two"]);

      end();
      install();
      expect(told).toEqual(["one", "two", "two"]);
    });

    it("rejects with the reason of a browser that refuses", async () => {
      const { appInstaller, offer, refuse } = setup();
      const cause = new Error("no gesture");
      offer();
      refuse(cause);

      await expect(appInstaller.prompt()).rejects.toBe(cause);
    });
  });
}
