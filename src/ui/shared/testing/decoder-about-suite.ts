// What About of both UIs shows about the licences and the source of the decoder
// of old formats. Each UI runs these tests on itself.
import { describe, expect, it } from "vitest";

import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { aboutPanel } from "./settings.ts";

/** Shows a UI with no video open, wired as the test says. */
type RenderEmpty = (
  wiring?: ConstructorParameters<typeof AppHarness>[0],
) => Promise<AppHarness>;

/** Every link of About by its name, with the file it opens on the same site. */
export const ABOUT_LINKS = [
  ["Third-party software", "/licenses/third-party.txt"],
  ["LGPL 2.1 licence text", "/licenses/LGPL-2.1.txt"],
  ["README.md", "/decoder-source/README.md"],
  ["build.sh", "/decoder-source/build.sh"],
  ["fragments.json", "/decoder-source/fragments.json"],
  ["changes.diff", "/decoder-source/changes.diff"],
  ["ffmpeg-9.0.2.tar.xz", "/decoder-source/ffmpeg-9.0.2.tar.xz"],
  ["libav.js-6.11.9.0.2.tar.xz", "/decoder-source/libav.js-6.11.9.0.2.tar.xz"],
  ["emfiberthreads-1.3.tar.gz", "/decoder-source/emfiberthreads-1.3.tar.gz"],
] as const;

/** The tests of the part of About of the UI that `renderEmpty` shows. */
export function describeDecoderAbout(renderEmpty: RenderEmpty): void {
  /** The UI with About open. */
  async function renderAbout() {
    const { app } = await renderEmpty();
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
  }

  describe("the licences in About", () => {
    it.each([
      "This software uses libraries from the FFmpeg project under the LGPLv2.1",
      "The sound and picture of old video formats are decoded by FFmpeg.",
    ])("say: %s", async (sentence) => {
      await renderAbout();

      await expect
        .element(aboutPanel.getByText(sentence, { exact: true }))
        .toBeVisible();
    });

    it.each(["Open-source licences", "Source code of the decoder"])(
      "stand under the heading %s",
      async (name) => {
        await renderAbout();

        await expect
          .element(aboutPanel.getByRole("heading", { name, exact: true }))
          .toBeVisible();
      },
    );

    it("link to every file in a new tab, so that a video goes on", async () => {
      await renderAbout();

      const links = aboutPanel.getByRole("link").elements();

      expect(
        links.map((link) => [
          link.textContent.trim(),
          link.getAttribute("href"),
        ]),
      ).toEqual(ABOUT_LINKS);
      for (const link of links) {
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toBe("noopener");
      }
    });
  });
}
