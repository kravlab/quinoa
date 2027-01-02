// The state of the decoder of old video formats and what Settings does with it
// (ADR 0005), through the app.
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeConversionDecoder } from "./testing/fake-conversion-decoder.ts";

/** Runs the command with this id and waits as `open` does. */
async function run(
  harness: AppHarness,
  id: "app.download-decoder" | "app.remove-decoder",
): Promise<void> {
  harness.app.commands.run({ id });
  await settled();
}

describe("a device that cannot convert", () => {
  it.each(["app.download-decoder", "app.remove-decoder"] as const)(
    "is left as it is by %s",
    async (id) => {
      const harness = new AppHarness({
        conversionDecoder: new FakeConversionDecoder({ state: "unavailable" }),
      });

      await run(harness, id);

      expect(read(harness.app.oldFormats.state)).toBe("unavailable");
      expect(harness.notices).toEqual([]);
    },
  );
});

describe("app.download-decoder", () => {
  it("takes a failure without the typed error for an unexpected one", async () => {
    const conversionDecoder = new FakeConversionDecoder();
    vi.spyOn(conversionDecoder, "download").mockRejectedValue(new Error("bug"));
    const harness = new AppHarness({ conversionDecoder });

    await run(harness, "app.download-decoder");

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
  });
});

describe("app.remove-decoder", () => {
  it("removes the decoder, whose state the app shows", async () => {
    const harness = new AppHarness();
    expect(read(harness.app.oldFormats.state)).toBe("present");

    await run(harness, "app.remove-decoder");

    expect(read(harness.app.oldFormats.state)).toBe("absent");
  });

  it("takes a removal that fails for an unexpected error", async () => {
    const harness = new AppHarness();
    harness.conversionDecoder.removals.fail(new Error("locked"));

    await run(harness, "app.remove-decoder");

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
    expect(read(harness.app.oldFormats.state)).toBe("present");
  });
});
