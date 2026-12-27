// The build version, which the app shows and logs (UI-4, BUILD-23).
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";

describe("the build version", () => {
  it("is there for the UI to show (UI-4)", () => {
    expect(new AppHarness().app.buildVersion).toBe("0123abc");
  });

  it("is logged once at the start, before anything else (BUILD-23)", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(new Error("no database"));
    const harness = new AppHarness({ storage });
    const entry = {
      code: "build.version",
      level: "log-only",
      params: { version: "0123abc" },
    };

    expect(harness.versionEntries).toEqual([entry]);
    expect(harness.logger.entries).toEqual([]);

    await settled();
    expect(harness.versionEntries).toEqual([entry]);
    expect(harness.logger.entries).toMatchObject([
      { code: "store.settings-not-saved" },
    ]);
  });
});
