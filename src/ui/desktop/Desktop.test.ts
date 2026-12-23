// The desktop UI as the user perceives it: by roles and visible text (UI-1).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { renderDesktop } from "./testing/render-desktop.ts";

describe("Desktop", () => {
  it("shows the app name as the heading of its main landmark", async () => {
    await renderDesktop();

    await expect
      .element(page.getByRole("main").getByRole("heading", { level: 1 }))
      .toHaveTextContent("Quinoa");
  });

  it("marks itself as the desktop UI, for tests to tell the UIs apart", async () => {
    await renderDesktop();

    await expect
      .element(page.getByRole("main"))
      .toHaveAttribute("data-ui", "desktop");
  });

  it("lets the user open a file while no video is open (UI-9)", async () => {
    const { fileAccess } = await renderDesktop();
    fileAccess.nextPick("cancelled");

    await page.getByRole("button", { name: "Open file" }).click();

    expect(fileAccess.dialogsShown).toBe(1);
  });

  it("says in the empty video area why a video did not open (ERR-4)", async () => {
    const harness = await renderDesktop();
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 1.mkv");

    // Next to the heading, unlike the Notice with the same text.
    await expect
      .element(page.getByRole("main").getByRole("paragraph"))
      .toHaveTextContent(
        "“Episode 1.mkv” cannot be opened: the browser does not support its format.",
      );
  });

  it("does not say it over an open video", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 1.mkv");

    await expect
      .element(
        page
          .getByRole("alert")
          .getByText(
            "“Episode 1.mkv” cannot be opened: the browser does not support its format.",
          ),
      )
      .toBeVisible();
    expect(page.getByRole("main").getByRole("paragraph").elements()).toEqual(
      [],
    );
    await expect
      .element(page.getByRole("slider", { name: "Playback position" }))
      .toBeVisible();
  });
});
