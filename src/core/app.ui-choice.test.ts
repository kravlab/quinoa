// The UI that the user has chosen (UI-2, UI-3) as one of the App settings
// (STORE-2), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { nextVisit } from "./testing/stored-video.ts";
import type { UiChoice } from "./ui-choice.ts";

/** Chooses a UI in the settings. */
const setUi = ({ app }: AppHarness, ui: UiChoice) =>
  app.commands.run({ id: "app.set-ui", args: { ui } });

/** The choice that the app shows. */
const uiChoiceOf = ({ app }: AppHarness) => read(app.uiChoice);

describe("app.set-ui", () => {
  it("changes the choice, which is auto at first (UI-3)", () => {
    const harness = new AppHarness();
    expect(uiChoiceOf(harness)).toBe("auto");

    setUi(harness, "mobile");

    expect(uiChoiceOf(harness)).toBe("mobile");
  });

  it("is remembered and written at once, but not without a change (STORE-10)", async () => {
    const first = new AppHarness();
    await settled();
    setUi(first, "desktop");
    await settled();
    expect(first.storage.writes.appSettings).toBe(1);

    setUi(first, "desktop");
    await settled();
    expect(first.storage.writes.appSettings).toBe(1);
    expect(uiChoiceOf(await nextVisit(first))).toBe("desktop");
  });

  it("wins over the stored choice also before the App settings are read", async () => {
    const first = new AppHarness();
    setUi(first, "desktop");
    await settled();
    const letGo = first.storage.holdOpen();
    const second = await nextVisit(first);

    setUi(second, "mobile");
    letGo();
    await settled();

    expect(uiChoiceOf(second)).toBe("mobile");
    expect(uiChoiceOf(await nextVisit(second))).toBe("mobile");
  });

  // Auto is also what the app shows while it does not know the stored choice.
  it("takes auto for a choice before the App settings are read (UI-3)", async () => {
    const first = new AppHarness();
    setUi(first, "mobile");
    await settled();
    const letGo = first.storage.holdOpen();
    const second = await nextVisit(first);

    setUi(second, "auto");
    letGo();
    await settled();

    expect(uiChoiceOf(second)).toBe("auto");
    expect(uiChoiceOf(await nextVisit(second))).toBe("auto");
  });
});

describe("the UI choice at the start", () => {
  it("is the stored one once the App settings are read (UI-2)", async () => {
    const first = new AppHarness();
    setUi(first, "mobile");
    await settled();

    const second = await nextVisit(first);

    await expect(second.app.uiChoiceAtStart).resolves.toBe("mobile");
  });

  it("is auto after 1 s without them, whatever comes later (UI-2)", async () => {
    const first = new AppHarness();
    setUi(first, "mobile");
    await settled();
    const letGo = first.storage.holdOpen();
    const second = await nextVisit(first);
    let atStart: UiChoice | undefined;
    void second.app.uiChoiceAtStart.then((choice) => (atStart = choice));

    second.clock.advance(999);
    await settled();
    expect(atStart).toBeUndefined();
    second.clock.advance(1);
    await settled();
    expect(atStart).toBe("auto");

    letGo();
    await settled();
    expect(atStart).toBe("auto");
    expect(uiChoiceOf(second)).toBe("mobile");
  });

  it("leaves no timer behind once it is known", async () => {
    const { clock } = await nextVisit(new AppHarness());

    expect(clock.waiting).toBe(0);
  });

  it.each(["failOpen", "failReads"] as const)(
    "is auto when they cannot be read: %s (UI-2, STORE-16)",
    async (fail) => {
      const first = new AppHarness();
      setUi(first, "mobile");
      await settled();
      first.storage[fail](new Error("broken"));

      const second = await nextVisit(first);

      await expect(second.app.uiChoiceAtStart).resolves.toBe("auto");
    },
  );
});
