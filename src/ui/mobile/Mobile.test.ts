// The mobile UI as the user perceives it: by roles and visible text (UI-1).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { renderMobile } from "./testing/render-mobile.ts";

describe("Mobile", () => {
  it("shows the app name as the heading of its main landmark", async () => {
    await renderMobile();

    await expect
      .element(page.getByRole("main").getByRole("heading", { level: 1 }))
      .toHaveTextContent("Quinoa");
  });

  it("marks itself as the mobile UI, for tests to tell the UIs apart", async () => {
    await renderMobile();

    await expect
      .element(page.getByRole("main"))
      .toHaveAttribute("data-ui", "mobile");
  });

  it("says in the empty video area why a video did not open (ERR-4)", async () => {
    const harness = await renderMobile();
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 1.mkv");

    await expect
      .element(page.getByRole("main").getByRole("paragraph"))
      .toHaveTextContent(
        "“Episode 1.mkv” cannot be opened: the browser does not support its format.",
      );
    // The Notice with the same text offers it as well.
    await expect
      .element(
        page
          .getByTestId("video-area")
          .getByRole("button", { name: "Open file", exact: true }),
      )
      .toBeVisible();
  });

  it("fills the screen", async () => {
    await page.viewport(360, 740);
    await renderMobile();

    const main = page.getByRole("main").element();

    expect(main.getBoundingClientRect()).toMatchObject({
      x: 0,
      y: 0,
      width: 360,
      height: 740,
    });
  });
});
