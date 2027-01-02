// What Settings of both UIs show about the decoder of old formats. Each UI runs
// these tests on itself.
import { describe, expect, it } from "vitest";

import { read } from "../../../core/observable.ts";
import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { FakeConversionDecoder } from "../../../core/testing/fake-conversion-decoder.ts";
import { decoderButton, decoderPart, decoderStatus } from "./decoder.ts";
import { settingsPanel } from "./settings.ts";

/** Shows a UI with no video open, wired as the test says. */
type RenderEmpty = (
  wiring?: ConstructorParameters<typeof AppHarness>[0],
) => Promise<AppHarness>;

/** The tests of the part of Settings of the UI that `renderEmpty` shows. */
export function describeDecoderSettings(renderEmpty: RenderEmpty): void {
  /** The UI with Settings open, on a device that stands so with the decoder. */
  async function renderSettings(state: "absent" | "present" | "checking") {
    const harness = await renderEmpty({
      conversionDecoder: new FakeConversionDecoder({ state }),
    });
    harness.app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();
    return harness;
  }

  /**
   * Waits until the state is said so. The text is compared as it is, as the
   * matchers of the browser take a no-break space for another text.
   */
  const says = (text: string) =>
    expect.poll(() => decoderStatus.element().textContent).toBe(text);

  describe("the decoder in Settings", () => {
    it("is said not to be there, with what it is for, and downloaded on Download", async () => {
      const { conversionDecoder } = await renderSettings("absent");
      await says("Not downloaded (about 2\u00a0MB)");
      // What makes a screen reader tell each change of it.
      await expect
        .element(decoderStatus)
        .toHaveAttribute("aria-live", "polite");
      await expect
        .element(
          decoderPart.getByText(
            "The decoder plays videos in old formats such as AVI, MPG and WMV, and sound such as AC-3.",
            { exact: true },
          ),
        )
        .toBeVisible();

      await decoderButton("Download").click();

      await expect.element(decoderButton("Remove")).toBeVisible();
      await says("Downloaded (about 2\u00a0MB)");
      expect(read(conversionDecoder.state)).toBe("present");
    });

    it("is removed on Remove", async () => {
      const { conversionDecoder } = await renderSettings("present");

      await decoderButton("Remove").click();

      await expect.element(decoderButton("Download")).toBeVisible();
      await says("Not downloaded (about 2\u00a0MB)");
      expect(read(conversionDecoder.state)).toBe("absent");
    });

    it("is said to be downloading, with a button that does nothing more", async () => {
      const { conversionDecoder } = await renderSettings("absent");
      const letGo = conversionDecoder.downloads.hold();
      let downloads = 0;
      conversionDecoder.state.subscribe((state) => {
        if (state === "downloading") downloads += 1;
      });

      await decoderButton("Download").click();

      await says("Downloading the decoder…");
      const button = decoderButton("Download");
      await expect.element(button).toHaveAttribute("aria-disabled", "true");
      // It keeps the focus, and another press changes nothing.
      await expect.element(button).toHaveFocus();
      await button.click({ force: true });
      expect(downloads).toBe(1);
      letGo();
      await expect.element(decoderButton("Remove")).toBeVisible();
    });

    it.each(["checking", "unavailable"] as const)(
      "is not there while the device is %s",
      async (state) => {
        const harness = await renderEmpty({
          conversionDecoder: new FakeConversionDecoder({ state }),
        });
        harness.app.commands.run({ id: "app.open-settings" });
        await expect.element(settingsPanel).toBeVisible();

        expect(decoderPart.elements()).toEqual([]);
        expect(decoderStatus.elements()).toEqual([]);
      },
    );
  });
}
