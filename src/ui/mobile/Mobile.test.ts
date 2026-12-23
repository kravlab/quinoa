// The mobile UI as the user perceives it: by roles and visible text (UI-1).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import Mobile from "./Mobile.svelte";

describe("Mobile", () => {
  it("shows the app name as the heading of its main landmark", async () => {
    await render(Mobile);

    await expect
      .element(page.getByRole("main").getByRole("heading", { level: 1 }))
      .toHaveTextContent("Quinoa");
  });

  it("marks itself as the mobile UI, for tests to tell the UIs apart", async () => {
    await render(Mobile);

    await expect
      .element(page.getByRole("main"))
      .toHaveAttribute("data-ui", "mobile");
  });
});
