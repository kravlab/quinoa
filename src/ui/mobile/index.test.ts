// The entry the composition root loads by dynamic import (UI-1).
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { AppHarness } from "../../core/testing/app-harness.ts";
import { mountUi } from "./index.ts";

/** Where the UI goes; emptied afterwards, as nothing else unmounts it. */
const target = document.createElement("div");
afterEach(() => {
  target.replaceChildren();
  target.remove();
});

describe("mountUi", () => {
  it("mounts the mobile UI of the given app into the given element", async () => {
    document.body.append(target);
    const { app, fileAccess } = new AppHarness();
    fileAccess.nextPick("cancelled");

    mountUi(target, app);

    const main = page.elementLocator(target).getByRole("main");
    await expect.element(main).toHaveAttribute("data-ui", "mobile");
    await main.getByRole("button", { name: "Open file" }).click();
    expect(fileAccess.dialogsShown).toBe(1);
  });
});
