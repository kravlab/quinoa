// What the empty video area of both UIs shows about the decoder of old formats.
// Each UI runs these tests on itself.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../../core/observable.ts";
import { AppHarness, settled } from "../../../core/testing/app-harness.ts";
import { FakeConversionDecoder } from "../../../core/testing/fake-conversion-decoder.ts";
import { downloadStatus, emptyArea, offer, withoutDecoder } from "./decoder.ts";
import { button } from "./locators.ts";
import { boxOf, measured } from "./looks.ts";

/** Shows a UI with no video open, wired as the test says. */
type RenderEmpty = (
  wiring?: ConstructorParameters<typeof AppHarness>[0],
) => Promise<AppHarness>;

/** The tests of the empty video area of the UI that `renderEmpty` shows. */
export function describeDecoderOffer(renderEmpty: RenderEmpty): void {
  describe("the offer of the decoder in the empty video area", () => {
    it("asks at the first start, and leaves Open file there", async () => {
      await renderEmpty(withoutDecoder());

      await expect.element(offer).toBeVisible();
      await expect.element(button("Download")).toBeVisible();
      await expect.element(button("Not now")).toBeVisible();
      await expect.element(button("Open file")).toBeVisible();
    });

    it("is gone after Not now, with nothing downloaded", async () => {
      const { conversionDecoder } = await renderEmpty(withoutDecoder());

      await button("Not now").click();

      await expect.element(offer).not.toBeInTheDocument();
      expect(button("Download").elements()).toEqual([]);
      expect(button("Not now").elements()).toEqual([]);
      expect(read(conversionDecoder.state)).toBe("absent");
    });

    it("says in place of its buttons that it is downloading, and moves nothing", async () => {
      const { conversionDecoder } = await renderEmpty(withoutDecoder());
      const letGo = conversionDecoder.downloads.hold();
      await expect.element(button("Download")).toBeVisible();
      // There before the download, or a screen reader would not tell of it.
      expect(downloadStatus.element().getAttribute("aria-live")).toBe("polite");
      expect(downloadStatus.element().textContent).toBe("");
      const tops = () =>
        [page.getByRole("heading", { level: 1 }), button("Open file"), offer]
          .map(boxOf)
          .map(({ top }) => top);
      const before = tops();

      await button("Download").click();

      await expect.element(downloadStatus).toHaveTextContent("Downloading…");
      await expect.element(downloadStatus).toBeVisible();
      expect(button("Download").elements()).toEqual([]);
      expect(button("Not now").elements()).toEqual([]);
      expect(tops()).toEqual(before);
      letGo();
      await expect.element(offer).not.toBeInTheDocument();
      expect(downloadStatus.element().textContent).toBe("");
      expect(read(conversionDecoder.state)).toBe("present");
    });

    it("goes with a download that fails, which a Notice tells with Download", async () => {
      const { conversionDecoder } = await renderEmpty(withoutDecoder());
      conversionDecoder.downloads.fail(new Error("offline"));

      await button("Download").click();

      const notice = page.getByRole("alert");
      await expect
        .element(
          notice.getByText(
            "The decoder for old formats could not be downloaded. Check your internet connection and try again.",
            { exact: true },
          ),
        )
        .toBeVisible();
      expect(offer.elements()).toEqual([]);
      conversionDecoder.downloads.restore();
      await notice.getByRole("button", { name: "Download" }).click();
      await expect.poll(() => read(conversionDecoder.state)).toBe("present");
    });

    it.each(["checking", "unavailable", "present"] as const)(
      "does not ask while the decoder is %s",
      async (state) => {
        await renderEmpty({
          conversionDecoder: new FakeConversionDecoder({ state }),
        });
        await settled();
        await measured();

        expect(offer.elements()).toEqual([]);
        expect(button("Download").elements()).toEqual([]);
        expect(button("Not now").elements()).toEqual([]);
      },
    );

    it.each(["app.decline-decoder", "app.download-decoder"] as const)(
      "does not ask at a later start after %s",
      async (id) => {
        const first = new AppHarness(withoutDecoder());
        // The state stays "absent", so only the answer can end the question.
        first.conversionDecoder.downloads.fail(new Error("offline"));
        await settled();
        first.app.commands.run({ id });
        await settled();

        await renderEmpty({
          storage: first.storage,
          clock: first.clock,
          idGenerator: first.idGenerator,
          conversionDecoder: new FakeConversionDecoder({
            onDeviceOf: first.conversionDecoder,
          }),
        });
        await settled();
        await measured();

        expect(offer.elements()).toEqual([]);
        expect(button("Download").elements()).toEqual([]);
      },
    );
  });

  describe("a video that needs the decoder, in the empty video area", () => {
    /** The UI with no video open, after one was picked that needs the decoder. */
    async function renderRefused() {
      const harness = await renderEmpty(withoutDecoder());
      harness.nextOpen({ reason: "needs-decoder" });
      await harness.open("Holiday.avi");
      return harness;
    }
    const download = emptyArea.getByRole("button", { name: "Download" });
    const openFile = emptyArea.getByRole("button", { name: "Open file" });
    const failure = emptyArea.getByText(
      "“Holiday.avi” cannot be opened without the decoder for old formats. Download it (about 2\u00a0MB).",
      { exact: true },
    );

    it("has Download beside Open file, and no question besides", async () => {
      await renderRefused();

      await expect.element(failure).toBeVisible();
      await expect.element(download).toBeVisible();
      expect(boxOf(download).top).toBe(boxOf(openFile).top);
      expect(boxOf(download).right).toBeLessThan(boxOf(openFile).left);
      expect(offer.elements()).toEqual([]);
      expect(button("Not now").elements()).toEqual([]);
    });

    it("opens once Download has brought the decoder, said so meanwhile", async () => {
      const harness = await renderRefused();
      const letGo = harness.conversionDecoder.downloads.hold();
      const tops = () => [failure, openFile].map(boxOf).map(({ top }) => top);
      const before = tops();

      await download.click();

      await expect.element(downloadStatus).toHaveTextContent("Downloading…");
      await expect.element(downloadStatus).toBeVisible();
      expect(download.elements()).toEqual([]);
      expect(offer.elements()).toEqual([]);
      expect(tops()).toEqual(before);
      letGo();
      await expect
        .poll(() => harness.playbackSession?.fileName)
        .toBe("Holiday.avi");
    });

    it("of another kind goes before the question, which it hides", async () => {
      const harness = await renderEmpty(withoutDecoder());
      await expect.element(offer).toBeVisible();
      harness.nextOpen({ reason: "unsupported" });

      await harness.open("a.mkv");

      await expect.element(offer).not.toBeInTheDocument();
      expect(download.elements()).toEqual([]);
      await expect.element(openFile).toBeVisible();
    });
  });
}
