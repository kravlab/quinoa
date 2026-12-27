// Installing the app (BUILD-19) and what follows it (BUILD-20), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeStorageQuota } from "./testing/fake-storage-quota.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

describe("the availability of app.install", () => {
  it("is true only while the browser offers to install the app (BUILD-19)", () => {
    const { app, appInstaller } = new AppHarness();
    const installable = app.commands.available("app.install");
    expect(read(installable)).toBe(false);

    appInstaller.offer();
    expect(read(installable)).toBe(true);

    appInstaller.install();
    expect(read(installable)).toBe(false);
  });
});

describe("app.install", () => {
  // A browser wants the user gesture, which is over after the first await.
  it("asks the user before the command returns, once per offer (BUILD-19)", async () => {
    const harness = new AppHarness();
    const { app, appInstaller } = harness;
    appInstaller.offer();

    app.commands.run({ id: "app.install" });
    expect(appInstaller.prompts).toBe(1);

    app.commands.run({ id: "app.install" });
    await settled();
    expect(appInstaller.prompts).toBe(1);
    expect(harness.notices).toEqual([]);
  });
});

describe("the request for persistent storage after an installation", () => {
  it("is made also when storage was persisted before (BUILD-20)", async () => {
    const { appInstaller, storageQuota } = new AppHarness();
    await settled();
    expect(storageQuota.persistRequests).toBe(1);

    appInstaller.install();

    expect(storageQuota.persistRequests).toBe(2);
  });

  it("is only logged when it is refused (STORE-18)", async () => {
    const storageQuota = new FakeStorageQuota();
    storageQuota.refusePersist();
    const harness = new AppHarness({ storageQuota });
    await settled();

    harness.appInstaller.install();
    await settled();

    const entry = { code: "store.not-persisted", level: "warning", params: {} };
    // One from the start and one from the installation.
    expect(harness.logger.entries).toEqual([entry, entry]);
    expect(harness.notices).toEqual([]);
    expect(read(harness.app.dictionaries.storageNotPersisted)).toBe(true);
  });

  it("ends the warning and its Notice when it is granted (STORE-18, ERR-6)", async () => {
    const storageQuota = new FakeStorageQuota();
    storageQuota.refusePersist();
    const harness = new AppHarness({ storageQuota });
    await harness.importDictionaries(...dictionaryNamed("one", "One"));
    expect(harness.notices).toEqual([
      { code: "store.not-persisted", params: {} },
    ]);

    storageQuota.grantPersist();
    harness.appInstaller.install();
    await settled();

    expect(harness.notices).toEqual([]);
    expect(read(harness.app.dictionaries.storageNotPersisted)).toBe(false);
  });
});
